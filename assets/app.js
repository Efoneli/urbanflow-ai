"use strict";
const D=window.URBANFLOW_DATA;
const el=id=>document.getElementById(id);
const fmt=(n,dec=0)=>Number(n).toLocaleString("en-US",{minimumFractionDigits:dec,maximumFractionDigits:dec});
const hour=h=>String(h).padStart(2,"0")+":00";
const esc=s=>String(s).replace(/[&<>"']/g,v=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[v]));
function kpis(id,items){el(id).innerHTML=items.map(([label,value,note])=>`<article class="kpi"><div class="kpi-label">${esc(label)}</div><div class="kpi-value">${esc(value)}</div><div class="kpi-note">${esc(note)}</div></article>`).join("")}
function statRows(id,items){el(id).innerHTML=items.map(([label,value])=>`<div class="stat-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join("")}
const s=D.summary,q=D.data_quality,model=D.selected_model,best=D.models[model].test;
kpis("overview-kpis",[
 ["Hourly records",fmt(q.unique_hours),fmt(q.raw_rows)+" raw dataset rows"],
 ["Average hourly volume",fmt(s.observed_mean),"Vehicles per observed hour"],
 ["Peak observed volume",fmt(s.observed_max),"Vehicles in one hour"],
 ["Model test RMSE",fmt(best.rmse,1),"Vehicles per hourly interval"]
]);
el("profile-note").textContent="Mean weekday volume peaks at "+hour(s.peak_weekday_hour)+"; weekend peak at "+hour(s.peak_weekend_hour)+".";
el("model-highlight").innerHTML=`<div class="model-name">${esc(model)}</div><div class="model-score">${fmt(best.rmse,1)} <small style="font-size:12px;letter-spacing:0">RMSE</small></div><p>${D.test_rmse_improvement_pct>=0?fmt(D.test_rmse_improvement_pct,2)+"% lower":fmt(-D.test_rmse_improvement_pct,2)+"% higher"} test RMSE vs ${esc(D.baseline.toLowerCase())}.</p>`;
statRows("pattern-stats",[["90th percentile threshold",fmt(s.p90_threshold)+" veh/h"],["Hours at or above threshold",fmt(s.high_volume_hours)],["Peak average weekday hour",hour(s.peak_weekday_hour)],["Peak average weekend hour",hour(s.peak_weekend_hour)],["Complete observed days",fmt(s.complete_days)]]);
const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
let heat='<span></span>'+Array.from({length:24},(_,i)=>`<span class="heat-label">${i%3===0?i:""}</span>`).join("");
let hi=Math.max(...D.heatmap.flat());
D.heatmap.forEach((row,i)=>{heat+=`<span class="heat-rowlabel">${days[i]}</span>`+row.map((v,h)=>{const t=Math.min(1,v/hi);const rgb=[230-222*t,244-119*t,242-135*t].map(Math.round).join(",");return `<span class="heat-cell" role="cell" title="${days[i]} ${hour(h)}: ${fmt(v)} vehicles/hour" aria-label="${days[i]} ${hour(h)}: ${fmt(v)} vehicles/hour" style="background:rgb(${rgb})"></span>`}).join("")});
el("heatmap").innerHTML=heat;
kpis("forecast-kpis",[
 ["Selected model",model,"Lowest validation RMSE"],
 ["Test RMSE",fmt(best.rmse,1),"Vehicles per hourly interval"],
 ["Test MAE",fmt(best.mae,1),"Vehicles per hourly interval"],
 ["Test R²",fmt(best.r2,3),fmt(D.splits.test.count)+" eligible test hours"]
]);
el("model-rows").innerHTML=Object.entries(D.models).sort((a,b)=>a[1].validation.rmse-b[1].validation.rmse).map(([name,m])=>`<tr class="${name===model?"selected":""}"><td>${esc(name)}${name===model?'<span class="tag">Selected</span>':''}</td><td>${fmt(m.validation.rmse,2)}</td><td>${fmt(m.test.rmse,2)}</td><td>${fmt(m.test.mae,2)}</td><td>${fmt(m.test.r2,4)}</td></tr>`).join("");
statRows("quality-stats",[["Raw observations",fmt(q.raw_rows)],["Unique hourly observations",fmt(q.unique_hours)],["Identical duplicate rows",fmt(q.duplicate_rows)],["Missing clock hours",fmt(q.missing_hours)],["Eligible benchmark hours",fmt(q.eligible_hours)],["Observed hours excluded by features",fmt(q.excluded_observed_hours)],["Zero-volume observations",fmt(q.zero_volume_hours)]]);
el("splits").innerHTML=Object.entries(D.splits).map(([k,v])=>`<div class="split"><b>${esc(k[0].toUpperCase()+k.slice(1))} · ${fmt(v.count)} hours</b><span>${esc(v.start)} — ${esc(v.end)}</span></div>`).join("");
el("features").innerHTML=D.features.map(f=>`<span>${esc(f)}</span>`).join("");
// Canvas-native charts: resolution-aware, no network dependencies.
function chart(id,series,labels,opts={}){
 const c=el(id); if(!c||c.offsetWidth===0)return;
 const w=c.clientWidth,h=Number(c.getAttribute("height"))||260,ratio=Math.min(2,window.devicePixelRatio||1);
 c.style.height=h+"px";c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
 const ctx=c.getContext("2d");ctx.scale(ratio,ratio);const p={l:52,r:17,t:14,b:35};const cw=w-p.l-p.r,ch=h-p.t-p.b;
 const all=series.flatMap(x=>x.data).filter(Number.isFinite);if(!all.length)return;
 const max=opts.max||Math.ceil(Math.max(...all)/1000)*1000||1;
 const x=i=>p.l+(opts.x?opts.x[i]:i)/(opts.x?Math.max(1,opts.x.at(-1)):Math.max(1,labels.length-1))*cw;
 const y=v=>p.t+ch-(v/max)*ch;
 ctx.font="11px system-ui";ctx.textAlign="right";ctx.textBaseline="middle";
 for(let i=0;i<=4;i++){const v=max*i/4,yy=y(v);ctx.strokeStyle="#e5ecee";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.l,yy);ctx.lineTo(w-p.r,yy);ctx.stroke();ctx.fillStyle="#75858d";ctx.fillText(fmt(v),p.l-8,yy)}
 ctx.textAlign="center";ctx.textBaseline="top";const steps=Math.max(2,Math.floor(cw/(opts.time?100:60)));
 for(let j=0;j<=steps;j++){const i=Math.round(j*(labels.length-1)/steps);ctx.fillStyle="#75858d";ctx.fillText(labels[i]||"",Math.max(p.l,Math.min(w-p.r,x(i))),h-p.b+9)}
 for(const line of series){ctx.strokeStyle=line.color;ctx.lineWidth=line.width||2.3;ctx.lineJoin="round";ctx.lineCap="round";ctx.setLineDash(line.dash||[]);ctx.beginPath();let prev=-1;
 line.data.forEach((v,i)=>{if(!Number.isFinite(v)){prev=-1;return}if(prev<0||(opts.x&&opts.breakGaps&&opts.x[i]-opts.x[prev]>1.1))ctx.moveTo(x(i),y(v));else ctx.lineTo(x(i),y(v));prev=i});ctx.stroke();ctx.setLineDash([])}
}
const profileSeries=[{data:D.profile.map(x=>x.weekday),color:"#0b9b85"},{data:D.profile.map(x=>x.weekend),color:"#7794d2"}];
const profileLabels=D.profile.map(x=>hour(x.hour));
const parse=t=>Date.parse(t.replace(" ","T")+":00Z"); // treat provided clock as a naive timeline, not a timezone conversion
const weeks=[];let group=null;
for(const row of D.predictions){
 const week=Math.floor(parse(row.time)/(7*86400000));
 if(!group||group.week!==week){group={week,rows:[]};weeks.push(group)}group.rows.push(row);
}
const windows=weeks.filter(x=>x.rows.length>=2).reverse();
el("window-select").innerHTML=windows.map((w,i)=>`<option value="${i}">${esc(w.rows[0].time.slice(0,10))} – ${esc(w.rows.at(-1).time.slice(0,10))}</option>`).join("");
function predictionChart(){
 const rows=windows[Number(el("window-select").value)]?.rows||[];
 if(!rows.length)return;
 const start=parse(rows[0].time);
 el("window-note").textContent=fmt(rows.length)+" eligible observations · "+rows[0].time+" to "+rows.at(-1).time;
 chart("prediction-chart",[{data:rows.map(x=>x.baseline),color:"#7794d2",dash:[5,4],width:1.5},{data:rows.map(x=>x.actual),color:"#334f62",width:2.2},{data:rows.map(x=>x.prediction),color:"#0b9b85",width:2}],rows.map(x=>x.time.slice(5,16)),{x:rows.map(x=>(parse(x.time)-start)/3600000),breakGaps:true,time:true});
}
el("window-select").addEventListener("change",predictionChart);
function scenario(){
 const r=Number(el("reduction").value),d=Number(el("distance").value),f=Number(el("factor").value);
 el("reduction-label").textContent=r+"%";el("distance-label").textContent=d+" km";el("factor-label").textContent=f.toFixed(2)+" kg CO₂e/km";
 const base=s.mean_daily_vehicles*d*f,after=base*(1-r/100),avoid=base-after;
 el("scenario-bars").innerHTML=[["Baseline",base],["Hypothetical scenario",after]].map(([label,v])=>`<div class="bar-row"><div class="bar-caption"><span>${label}</span><b>${fmt(v)} kg</b></div><div class="bar-track"><i style="width:${base?v/base*100:0}%"></i></div></div>`).join("");
 kpis("scenario-kpis",[["Average daily count",fmt(s.mean_daily_vehicles),"Complete historical days"],["Hypothetical trips avoided",fmt(s.mean_daily_vehicles*r/100),"Vehicle passages per day"],["Illustrative emissions avoided",fmt(avoid)+" kg","CO₂e per day, under assumptions"],["Scenario reduction",fmt(r)+"%","Linear scenario assumption"]]);
}
["reduction","distance","factor"].forEach(id=>el(id).addEventListener("input",scenario));el("reset").addEventListener("click",()=>{el("reduction").value=10;el("distance").value=5;el("factor").value=.2;scenario()});scenario();
const titles={overview:"Overview",patterns:"Traffic patterns",forecast:"Forecasting",sustainability:"Sustainability",research:"Methodology"};
function redraw(){const v=location.hash.slice(1)||"overview";if(v==="overview"||!titles[v]){chart("overview-profile",profileSeries,profileLabels);chart("monthly-chart",[{data:D.monthly.map(x=>x.mean),color:"#0b9b85"}],D.monthly.map(x=>x.month),{x:D.monthly.map(x=>{let [y,m]=x.month.split("-").map(Number);let [sy,sm]=D.monthly[0].month.split("-").map(Number);return (y-sy)*12+m-sm})});}else if(v==="patterns"){chart("pattern-profile",profileSeries,profileLabels)}else if(v==="forecast"){predictionChart()}}
function navigate(){let v=location.hash.slice(1);if(!titles[v])v="overview";document.querySelectorAll(".view").forEach(x=>x.hidden=x.id!==v);document.querySelectorAll("nav a").forEach(a=>{const active=a.dataset.view===v;a.classList.toggle("active",active);if(active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});el("breadcrumb").textContent=titles[v];el("sidebar").classList.remove("open");el("menu").setAttribute("aria-expanded","false");window.scrollTo(0,0);requestAnimationFrame(redraw)}
el("menu").addEventListener("click",()=>{const v=el("sidebar").classList.toggle("open");el("menu").setAttribute("aria-expanded",String(v))});window.addEventListener("hashchange",navigate);window.addEventListener("resize",redraw);navigate();
