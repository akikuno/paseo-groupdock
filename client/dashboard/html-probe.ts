/** What a page that shows nothing said about itself. All of it comes from the page: plain, bounded text. */
export type PageReport={blank:boolean,errors:string[],missing:string[]};

const LIMIT=3;
/**
 * Runs before the page's own scripts, on one line, and tells the pane whether anything can be seen.
 * It looks again while the page is empty, as some pages draw late, and stops at the first content.
 */
const PROBE=String.raw`(function(){
var host=window.parent,shadows=[],errors=[],missing=[],last="",OFFSET=__OFFSET__;
var own=/:(\d+):\d+\)?\s*$/.exec(String(new Error().stack).trim().split("\n").pop()||"");
var attach=Element.prototype.attachShadow;
function watch(){var root=attach.apply(this,arguments);if(shadows)shadows.push(root);return root}
if(attach)Element.prototype.attachShadow=watch;
function add(list,text){text=String(text).replace(/\s+/g," ").slice(0,200);if(text&&list.length<${LIMIT}&&list.indexOf(text)<0)list.push(text)}
addEventListener("error",function(e){
  var n=e.target;
  if(n&&n!==window&&n.getAttribute){add(missing,n.getAttribute("src")||n.getAttribute("href")||n.getAttribute("data")||n.localName);return}
  add(errors,(e.message||"Script error")+(own&&e.lineno&&e.filename===location.href?" ("+(e.lineno-own[1]+OFFSET)+":"+e.colno+")":""));
},true);
addEventListener("unhandledrejection",function(e){add(errors,e.reason&&e.reason.message||e.reason)});
document.addEventListener("securitypolicyviolation",function(e){if(e.effectiveDirective==="connect-src")add(missing,e.blockedURI)});
function box(r){return r.width>1&&r.height>1&&r.right>0&&r.bottom+scrollY>0}
function shown(n){return n.checkVisibility?n.checkVisibility({opacityProperty:true,visibilityProperty:true}):getComputedStyle(n).visibility!=="hidden"}
function paints(color){var p=(color.match(/[\d.]+/g)||[]).map(Number);return p.length>2&&(p.length<4||p[3]>0.02)&&!(p[0]>250&&p[1]>250&&p[2]>250)}
function seen(root,budget){
  var walk=document.createTreeWalker(root,5),n,range=document.createRange();
  while((n=walk.nextNode())&&budget.left-->0){
    if(n.nodeType===3){
      var p=n.parentElement||n.parentNode.host;
      if(!n.data.trim()||!p||/^(script|style|noscript|template|title)$/i.test(p.localName)||!shown(p))continue;
      range.selectNodeContents(n);
      if(box(range.getBoundingClientRect()))return true;
      continue;
    }
    if(n===document.body||!n.getBoundingClientRect||!box(n.getBoundingClientRect())||!shown(n))continue;
    if(n.localName==="img"){if(n.naturalWidth)return true;continue}
    if(/^(svg|canvas|video|iframe|object|embed|input|button|select|textarea|progress|meter|hr)$/.test(n.localName))return true;
    var s=getComputedStyle(n);
    if(s.backgroundImage!=="none"||paints(s.backgroundColor)||parseFloat(s.borderTopWidth)&&paints(s.borderTopColor))return true;
  }
  return !n?false:budget.left<=0;
}
function check(){
  var visible=false,budget={left:20000};
  if(innerWidth&&innerHeight){
    try{
      visible=!!document.body&&seen(document.body,budget);
      for(var i=0;i<shadows.length&&!visible;i++)visible=shadows[i].host.isConnected&&seen(shadows[i],budget);
    }catch(e){visible=true}
    var report={groupdockPage:{blank:!visible,errors:errors,missing:missing}},text=JSON.stringify(report);
    if(text!==last){last=text;host.postMessage(report,"*")}
  }
  if(!visible){setTimeout(check,1500);return}
  shadows=null;
  if(Element.prototype.attachShadow===watch)Element.prototype.attachShadow=attach;
}
var started=false;
function start(){if(!started){started=true;check()}}
addEventListener("load",function(){setTimeout(start,1200)});
setTimeout(start,6000);
})()`.replace(/\n\s*/g,"");

/** The page with the probe in front of it, after its doctype. */
export function probedPage(html:string):string{
  const head=/^\uFEFF?(?:\s|<!--[\s\S]*?-->)*<!doctype[^>]*>/i.exec(html)?.[0]??"";
  return `${head}<script>${PROBE.replace("__OFFSET__",String(head.split("\n").length))}</script>${html.slice(head.length)}`;
}

const texts=(value:unknown)=>Array.isArray(value)
  ?value.filter((s):s is string=>typeof s==="string"&&!!s.trim()).slice(0,LIMIT).map(s=>s.slice(0,200)):[];

/** Reads a message of the probe. A page can post anything, so nothing is taken for granted. */
export function pageReport(message:unknown):PageReport|null{
  const report=(message as {groupdockPage?:Record<string,unknown>}|null|undefined)?.groupdockPage;
  if(typeof report!=="object"||report===null||typeof report.blank!=="boolean")return null;
  return {blank:report.blank,errors:texts(report.errors),missing:texts(report.missing)};
}

/** Whether a script of the page asks if it is inside another page, as in `if(window!==top)return`. */
export function checksForFrame(html:string):boolean{
  const own=String.raw`(?:window|self|globalThis)(?:\.(?:self|window))?`,outer=String.raw`(?:(?:window|self|globalThis)\.)?(?:top|parent)`;
  const place=String.raw`(?:\.location(?:\.href)?)?`,end=String.raw`(?![\w$.(])`;
  const test=new RegExp(String.raw`(?:^|[^\w$.])(?:${own}${place}\s*[!=]==?\s*${outer}${place}${end}|${outer}${place}\s*[!=]==?\s*(?:${own}|location)${place}${end}|(?:window|self)\.frameElement\b)`);
  return (html.match(/<script\b[^>]*>[\s\S]*?<\/script/gi)??[]).some(script=>test.test(script));
}
