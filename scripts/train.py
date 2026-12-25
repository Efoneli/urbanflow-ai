"""Reproduce UrbanFlow's time-ordered traffic-volume research benchmark."""
from pathlib import Path
import json
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/Metro_Interstate_Traffic_Volume.csv.gz"
OUT = ROOT / "outputs"
ASSETS = ROOT / "assets"
SEED = 42
def metrics(a, p):
    return {"mae":round(float(mean_absolute_error(a,p)),4),
            "rmse":round(float(np.sqrt(mean_squared_error(a,p))),4),
            "r2":round(float(r2_score(a,p)),4)}
def stamp(x): return x.strftime("%Y-%m-%d %H:%M")
def main():
    OUT.mkdir(exist_ok=True); ASSETS.mkdir(exist_ok=True)
    raw = pd.read_csv(DATA, parse_dates=["date_time"])
    if raw.traffic_volume.isna().any() or (raw.traffic_volume<0).any():
        raise ValueError("Invalid traffic counts")
    conflicts = int(raw.groupby("date_time").traffic_volume.nunique().gt(1).sum())
    if conflicts: raise ValueError("Conflicting duplicate hourly counts")
    hourly = raw.groupby("date_time").traffic_volume.first().sort_index()
    full = hourly.asfreq("h") # explicit missing intervals; never fill from future
    f = pd.DataFrame({"actual":full})
    for lag in [1,2,3,24,48,168]:
        f[f"lag_{lag}"]=full.shift(lag)
    for n in [3,24]:
        f[f"mean_{n}"]=full.shift(1).rolling(n,min_periods=n).mean()
    h=f.index.hour; d=f.index.dayofweek; m=f.index.month
    f["hour_sin"]=np.sin(2*np.pi*h/24); f["hour_cos"]=np.cos(2*np.pi*h/24)
    f["dow_sin"]=np.sin(2*np.pi*d/7); f["dow_cos"]=np.cos(2*np.pi*d/7)
    f["weekend"]=(d>=5).astype(int)
    f["month_sin"]=np.sin(2*np.pi*(m-1)/12); f["month_cos"]=np.cos(2*np.pi*(m-1)/12)
    f=f.dropna()
    columns=[c for c in f.columns if c!="actual"]
    n=len(f); n_train=int(n*.7); n_val=int(n*.15)
    train=f.iloc[:n_train]; val=f.iloc[n_train:n_train+n_val]; test=f.iloc[n_train+n_val:]
    assert train.index.max()<val.index.min()<test.index.min()
    models={
        "Persistence":"lag_1",
        "Daily seasonal naive":"lag_24",
        "Weekly seasonal naive":"lag_168",
        "Ridge regression":make_pipeline(StandardScaler(),Ridge(alpha=10)),
        "Random forest":RandomForestRegressor(n_estimators=100,max_depth=15,min_samples_leaf=3,n_jobs=2,random_state=SEED),
        "Gradient boosting":HistGradientBoostingRegressor(max_iter=180,max_leaf_nodes=31,l2_regularization=1,random_state=SEED)
    }
    results={}; preds={}
    for name, model in models.items():
        if isinstance(model,str):
            vp=val[model].to_numpy(); tp=test[model].to_numpy()
        else:
            model.fit(train[columns],train.actual)
            vp=model.predict(val[columns]); tp=model.predict(test[columns])
        vp=np.maximum(vp,0);tp=np.maximum(tp,0)
        results[name]={"validation":metrics(val.actual,vp),"test":metrics(test.actual,tp)}
        preds[name]=tp
        print(name,results[name],flush=True)
    selected=min(results,key=lambda name:results[name]["validation"]["rmse"])
    baseline=min(list(models)[:3],key=lambda name:results[name]["validation"]["rmse"])
    improvement=100*(1-results[selected]["test"]["rmse"]/results[baseline]["test"]["rmse"])
    prediction=pd.DataFrame({"timestamp":test.index,"actual":test.actual.to_numpy(),
                             **{k:np.round(v,6) for k,v in preds.items()}})
    prediction.to_csv(OUT/"test_predictions.csv",index=False)
    quality={"raw_rows":len(raw),"unique_hours":len(hourly),"duplicate_rows":len(raw)-len(hourly),
             "conflicting_duplicates":conflicts,"calendar_hours":len(full),"missing_hours":int(full.isna().sum()),
             "eligible_hours":len(f),"excluded_observed_hours":len(hourly)-len(f),
             "first":stamp(hourly.index.min()),"last":stamp(hourly.index.max()),
             "zero_volume_hours":int((hourly==0).sum())}
    def split_info(x):
        return {"count":len(x),"start":stamp(x.index.min()),"end":stamp(x.index.max())}
    # Exploratory profile restricted to observed counts (no imputed missing hours).
    profile=[]
    for hour in range(24):
        profile.append({"hour":hour,
            "weekday":round(float(hourly[(hourly.index.hour==hour)&(hourly.index.dayofweek<5)].mean()),2),
            "weekend":round(float(hourly[(hourly.index.hour==hour)&(hourly.index.dayofweek>=5)].mean()),2)})
    hourly_df=hourly.to_frame("volume")
    monthly=hourly_df.resample("MS").volume.agg(["mean","count","sum"])
    monthly_records=[{"month":str(x.strftime("%Y-%m")),"mean":round(float(row["mean"]),2),"observed_hours":int(row["count"])}
                     for x,row in monthly.iterrows() if row["count"]]
    # Heatmap: average observed traffic volume by Monday–Sunday/hour.
    heatmap=[[round(float(hourly[(hourly.index.dayofweek==day)&(hourly.index.hour==hour)].mean()),2)
              for hour in range(24)] for day in range(7)]
    # Daily count only when all 24 clock hours observed; retrospective scenario baseline.
    daily=hourly_df.resample("D").volume.agg(["sum","count"])
    complete=daily[daily["count"]==24]
    mean_daily=float(complete["sum"].mean())
    threshold=float(hourly.quantile(.9))
    summary={"source":"UCI Metro Interstate Traffic Volume (Hogue, 2019)",
             "location":"I-94 westbound, ATR station 301, Minneapolis–St Paul, Minnesota, USA",
             "observed_mean":round(float(hourly.mean()),2),"observed_max":int(hourly.max()),
             "complete_days":len(complete),"mean_daily_vehicles":round(mean_daily,2),
             "p90_threshold":round(threshold,2),"high_volume_hours":int((hourly>=threshold).sum()),
             "peak_weekday_hour":int(max(profile,key=lambda x:x["weekday"])["hour"]),
             "peak_weekend_hour":int(max(profile,key=lambda x:x["weekend"])["hour"])}
    report={"experiment":"rolling_one_hour_ahead","seed":SEED,"selection_metric":"validation_rmse",
            "features":columns,"splits":{k:split_info(x) for k,x in [("train",train),("validation",val),("test",test)]},
            "models":results,"selected_model":selected,"baseline":baseline,
            "test_rmse_improvement_pct":round(improvement,2),"data_quality":quality,"summary":summary}
    (OUT/"metrics.json").write_text(json.dumps(report,indent=2))
    (OUT/"data_quality.json").write_text(json.dumps(quality,indent=2))
    # One record per eligible test hour; exact timestamps used for discontinuities.
    plot=[{"time":stamp(row.timestamp),"actual":int(row.actual),
           "prediction":round(float(row[selected]),2),"baseline":round(float(row[baseline]),2)}
          for _,row in prediction.iterrows()]
    dashboard={**report,"profile":profile,"monthly":monthly_records,"heatmap":heatmap,"predictions":plot}
    (ASSETS/"report-data.js").write_text("window.URBANFLOW_DATA = "+json.dumps(dashboard,separators=(",",":"),allow_nan=False)+";\n")
    print(json.dumps({**summary,**quality,"selected":selected,"baseline":baseline,"improvement":improvement,"splits":report["splits"]},indent=2))
if __name__=="__main__": main()
