# UrbanFlow AI — Intelligent Urban Mobility and Traffic Analytics

A completed, offline-ready research prototype investigating whether historical traffic counts and temporal context can predict hourly traffic volume. The project complements EcoGrid through a second smart-city application: transport analytics using **real observations**, rather than simulated measurements.

## Use the completed application

Extract the ZIP and open **index.html** in a modern browser. No installation, API key, server, database or internet connection is required for the dashboard. The historical dataset, benchmark outputs, and dashboard assets are included. The navigation provides five views: overview, traffic patterns, forecasting, sustainability and methodology. Forecast test windows are selectable, and the sustainability calculator uses adjustable assumptions.

To host the demo, publish this extracted directory as a static site. No build command is needed. The app is a historical research demonstration, not a live traffic monitoring system.

## Research question

How effectively do historical lagged traffic counts and known calendar features support one-hour-ahead estimates of traffic volume at a monitored corridor, compared with elementary statistical baselines?

## Dataset

- Source: Hogue, J. (2019). *Metro Interstate Traffic Volume*. UCI Machine Learning Repository. DOI: https://doi.org/10.24432/C5X60B
- Data page: https://archive.ics.uci.edu/dataset/492/metro+interstate+traffic+volume
- License: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
- 48,204 raw hourly records from 2012-10-02 to 2018-09-30, for westbound I-94 at ATR Station 301 between Minneapolis and St Paul, Minnesota, USA.
- 7,629 duplicate timestamp rows have identical counts; these are collapsed to 40,575 unique observed hours. There are 11,976 missing hours on the supplied local-clock timeline. No missing values are interpolated.
- The data file is the original compressed CSV from UCI. The user interface and ML outputs are transformed analyses. No Nigerian traffic observations are represented.
- Weather and holiday variables are present in the source, but only traffic counts and calendar information known at forecast origin are used in the benchmark.

## Data and forecasting methodology

The target is the vehicle count for hour t. Features are lag 1, 2, 3, 24, 48 and 168 hour counts; trailing 3-hour and 24-hour means shifted by one hour; cyclic hour, weekday and month features; weekend flag. Time is reindexed to each clock hour before computing lags. Gaps remain missing, and rows with incomplete feature history are excluded. The 27,714 eligible observations are divided chronologically into:

| Partition | Count | Date range (source local clock) |
|---|---:|---|
| Train | 19,399 | 2012-10-12 14:00 — 2017-09-27 11:00 |
| Validation | 4,157 | 2017-09-27 12:00 — 2018-04-05 23:00 |
| Test | 4,158 | 2018-04-06 00:00 — 2018-09-30 23:00 |

All models use identical evaluation hours. Baselines are last-hour persistence, daily seasonal naive and weekly seasonal naive. Learned models are ridge regression, random forest and histogram-based gradient boosting. All fitted estimators use training rows only. Validation RMSE controls selection, and the best baseline is also chosen by validation RMSE. Test scores use actual past observations at each successive forecast origin: **rolling one-step-ahead** evaluation, not a recursively simulated day-ahead forecast. No future actual values are used in feature calculations. The comparison is descriptive; no statistical significance claim is made.

### Benchmark results

| Model | Validation RMSE | Test MAE | Test RMSE | Test R² |
|---|---:|---:|---:|---:|
| Persistence | 818.18 | 587.24 | 816.29 | 0.8301 |
| Daily seasonal naive | 1036.61 | 532.79 | 1014.79 | 0.7374 |
| Weekly seasonal naive | 711.54 | 297.36 | 616.68 | 0.9030 |
| Ridge regression | 441.00 | 266.15 | 392.42 | 0.9607 |
| Random forest | 272.94 | 139.43 | 219.15 | 0.9878 |
| Gradient boosting | 259.51 | 135.36 | 208.78 | 0.9889 |

Gradient boosting was selected. Its test RMSE is **66.15% lower** than the selected weekly seasonal baseline, on the eligible historical test subset. This does not establish performance on another corridor or unobserved periods. MAE and RMSE measure error in hourly counts (vehicles per hour-long interval); R² is dimensionless. The observed mean across unique hours is 3,290.65 vehicles; the maximum is 7,280. Weekly and daily profiles show recurring high-volume periods.

## Sustainability scenario

The calculator computes a hypothetical scenario using average daily counts from 1,214 complete 24-hour days (79,017.33 vehicle passages/day). Baseline illustrative operational emissions = daily count × assumed segment distance (km) × assumed emissions factor (kg CO₂e/vehicle-km). Scenario emissions = baseline × (1 − assumed trip reduction). Defaults are 10%, 5 km, and 0.20 kg CO₂e/vehicle-km; they are **illustrative assumptions, not validated local values**. The model does not estimate causal effects of mode shift, displaced traffic, emissions inventories, energy use or congestion improvements.

## Repository layout

```
index.html             Ready-to-open dashboard
assets/                Styles, dashboard code and generated data
data/                  Original UCI compressed CSV and data attribution
scripts/train.py       Reproducible preprocessing, model evaluation and export
outputs/metrics.json   Full experiment and partition metrics
outputs/data_quality.json
outputs/test_predictions.csv
tests/test_research.py Automated result consistency checks
requirements.txt       Python dependencies for reproduction only
```

## Optional reproducibility

Python 3.12 was used to produce the included experiment. If you wish to rerun it, create an isolated Python environment and install the listed requirements, then run:

```bash
python -m pip install -r requirements.txt
python scripts/train.py
python -m unittest discover -s tests
```

Training updates the outputs and bundled dashboard data. The supplied dashboard already contains generated results. No reproduction is required to view it.

## Limitations and next research steps

- One US corridor sensor; not a traffic network or Nigeria-specific study. The 2012–2018 period is historical, not current.
- No speed, delay, travel time, occupancy or vehicle-class observations; volume is a relative intensity indicator, not measured congestion.
- Missing intervals and complete-case history requirements exclude 12,861 observed target hours; the eligible test subset may not represent the entire period.
- Supplied local clock has no timezone offset; repeated timestamps contain identical traffic counts. Timezone and daylight-saving ambiguity cannot be resolved from the file.
- Model selection uses a single chronological validation period and a single subsequent test period. Additional rolling-origin experiments, independent corridors and deployment monitoring would strengthen evidence.
- Scenario emissions are illustrative assumptions and do not establish real-world reductions.
- Future work: obtain time-aligned, appropriately licensed Nigerian traffic counts, speed and occupancy, evaluate cross-corridor generalization, and test real multi-step forecasts.

## Attribution

The original dataset is attributed to John Hogue and UCI under CC BY 4.0; see `data/ATTRIBUTION.md`. The dashboard and experiments are independent work, not endorsed by UCI. This is a technical portfolio prototype, not a peer-reviewed publication.
