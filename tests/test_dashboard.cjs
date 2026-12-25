// Local interaction logic smoke test with a minimal DOM/canvas adapter.
// This is not a substitute for visual testing in a real browser.
const fs=require("fs"),vm=require("vm"),assert=require("assert"),path=require("path");
const root=path.join(__dirname,"..");
const ids=new Map();
function node(id){
  if(ids.has(id))return ids.get(id);
  const listeners={};const n={id,innerHTML:"",textContent:"",value:"",hidden:false,style:{},clientWidth:800,offsetWidth:800,
    classList:{toggle(){return true},remove(){}},setAttribute(){},removeAttribute(){},addEventListener(event,cb){listeners[event]=cb},
    dispatch(event){listeners[event]?.()},getAttribute(){return "265"},getContext(){return new Proxy({}, {get(){return ()=>{}},set(){return true}})}};
  ids.set(id,n);return n;
}
for(const [id,v] of [["window-select","0"],["reduction","10"],["distance","5"],["factor","0.2"]])node(id).value=v;
const views=["overview","patterns","forecast","sustainability","research"].map(node);
const links=views.map(v=>({...node("nav-"+v.id),dataset:{view:v.id}}));
const doc={getElementById:node,querySelectorAll:s=>s===".view"?views:links};
const location={hash:"#overview"},window={devicePixelRatio:1,addEventListener(){},scrollTo(){}};
const ctx=vm.createContext({document:doc,window,location,requestAnimationFrame:cb=>cb(),console});
vm.runInContext(fs.readFileSync(path.join(root,"assets/report-data.js"),"utf8"),ctx);
vm.runInContext(fs.readFileSync(path.join(root,"assets/app.js"),"utf8"),ctx);
assert(node("overview-kpis").innerHTML.includes("40,575"));
assert(node("model-rows").innerHTML.includes("Gradient boosting"));
assert(node("heatmap").innerHTML.includes("Tue"));
assert(node("window-select").innerHTML.includes("option"));
node("reduction").value="0";node("reduction").dispatch("input");
assert(node("scenario-kpis").innerHTML.includes("0 kg"));
node("reset").dispatch("click");
assert.equal(node("reduction-label").textContent,"10%");
location.hash="#forecast";vm.runInContext("navigate()",ctx);
assert.equal(node("forecast").hidden,false);assert.equal(node("overview").hidden,true);
const old=node("window-note").textContent;
node("window-select").value="1";node("window-select").dispatch("change");
assert.notEqual(node("window-note").textContent,old);
console.log("Dashboard interaction logic passed (mock DOM and canvas).");
