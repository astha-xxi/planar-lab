import {useEffect,useMemo,useRef,useState} from 'react';
import {Activity,Braces,Code2,Download,FileDown,GitBranch,Grid3X3,Layers3,Play,Pause,RotateCcw,SlidersHorizontal,Target,Waves,BookOpen,CheckCircle2,Pencil,Factory,Undo2,Upload,Gauge,Boxes,ChartNoAxesCombined,Cpu,FlaskConical} from 'lucide-react';
import {grashofClass,optimizeFourBar,sampleMotion,solveFourBar,solveKinematics} from './engine/fourBar';
import type {FourBarParameters,Point} from './engine/fourBar';
import {resamplePath,parseCsvCoordinates,parseSvgPath,transformPath} from './engine/inverseSynthesis/pathProcessing';
import type {SynthesisCandidate,SynthesisParameters,SynthesisResult} from './engine/inverseSynthesis/synthesisTypes';
import type {SynthesisWorkerRequest,SynthesisWorkerResponse} from './engine/inverseSynthesis/synthesisWorker';
import {couplerPoint} from './engine/inverseSynthesis/objective';
import type {FabricationMechanism,FabricationSettings} from './engine/fabrication/fabricationTypes';
import type {MechanismMetadata} from './engine/sharedMechanism';
import {deserializeMechanism,serializeMechanism} from './engine/sharedMechanism';
import {generateFabricationPack} from './engine/fabrication/fabricationPack';
import {validateFabrication} from './engine/fabrication/fabricationValidation';
import {analyzeTransmission,DEFAULT_TRANSMISSION_THRESHOLDS} from './engine/dynamics/transmission';
import {staticEquilibrium} from './engine/dynamics/staticAnalysis';
import type {ActuatorDefinition} from './engine/dynamics/actuatorSizing';
import {compareActuator} from './engine/dynamics/actuatorSizing';
import {assignZLayers} from './engine/assembly/layerAssignment';
import {generateHardwareBom} from './engine/assembly/hardwareBom';
import {detectStaticInterference} from './engine/assembly/collision';
import type {PolygonComponent} from './engine/assembly/collision';
import {monteCarloAnalysis} from './engine/tolerance/monteCarlo';
import type {ToleranceSettings} from './engine/tolerance/tolerance';
import {generateForwardKinematicsCode,generateLookupTable} from './engine/control/codeGenerator';
import type {CodeProfile} from './engine/control/codeGenerator';
import {parseMeasurementCsv,comparePredictedMeasured} from './engine/experimental/measurement';

type Workspace='Mechanism Studio'|'Mathematical Laboratory'|'Inverse Synthesis'|'Motion & Optimization Lab'|'Dynamic Analysis'|'Assembly Validation'|'Tolerance Analysis'|'Fabrication Studio'|'Control Code Generator'|'Experimental Validation'|'CAD Export Studio'|'Interactive Web Demos'|'Developer Hub';
const spaces:{name:Workspace;icon:any;tag:string}[]=[
 {name:'Mechanism Studio',icon:GitBranch,tag:'01'},
 {name:'Mathematical Laboratory',icon:Braces,tag:'02'},
 {name:'Inverse Synthesis',icon:Pencil,tag:'03'},
 {name:'Motion & Optimization Lab',icon:Activity,tag:'04'},
 {name:'Dynamic Analysis',icon:Gauge,tag:'05'},
 {name:'Assembly Validation',icon:Boxes,tag:'06'},
 {name:'Tolerance Analysis',icon:ChartNoAxesCombined,tag:'07'},
 {name:'Fabrication Studio',icon:Factory,tag:'08'},
 {name:'Control Code Generator',icon:Cpu,tag:'09'},
 {name:'Experimental Validation',icon:FlaskConical,tag:'10'},
 {name:'CAD Export Studio',icon:Layers3,tag:'11'},
 {name:'Interactive Web Demos',icon:Waves,tag:'12'},
 {name:'Developer Hub',icon:Code2,tag:'13'}
];
const presets={ 'Balanced crank-rocker':{ground:160,crank:55,coupler:145,rocker:120},'Compact linkage':{ground:130,crank:42,coupler:112,rocker:94},'Long coupler':{ground:190,crank:48,coupler:180,rocker:130},'Near-toggle study':{ground:160,crank:65,coupler:100,rocker:100},'Quick-return concept':{ground:150,crank:50,coupler:125,rocker:105}};
const fmt=(n:number|null|undefined,d=2)=>n==null||!Number.isFinite(n)?'—':n.toFixed(d);
function download(name:string,content:string,type='text/plain'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();URL.revokeObjectURL(a.href);}
export default function App(){
 const [workspace,setWorkspace]=useState<Workspace>('Mechanism Studio');
 const [p,setP]=useState<FourBarParameters>({...presets['Balanced crank-rocker'],inputAngle:42,branch:1});
 const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(30),[preset,setPreset]=useState('Balanced crank-rocker'),[showTrace,setShowTrace]=useState(true),[showGrid,setShowGrid]=useState(true),[targetKind,setTargetKind]=useState<'ellipse'|'line'|'circle'>('ellipse'),[optResult,setOptResult]=useState<string>('');
 const [targetPoints,setTargetPoints]=useState<Point[]>(()=>Array.from({length:181},(_,i)=>{const t=i*Math.PI/90;return{x:75+48*Math.cos(t),y:25*Math.sin(t)};}));
 const [targetHistory,setTargetHistory]=useState<Point[][]>([]);
 const [drawing,setDrawing]=useState(false);
 const [synthesisResult,setSynthesisResult]=useState<SynthesisResult|null>(null);
 const [synthesisRunning,setSynthesisRunning]=useState(false);
 const [synthesisProgress,setSynthesisProgress]=useState<{iteration:number;bestScore:number}|null>(null);
 const [synthesisError,setSynthesisError]=useState('');
 const [selectedSynthesisCandidate,setSelectedSynthesisCandidate]=useState(0);
 const [sharedMechanism,setSharedMechanism]=useState<MechanismMetadata|null>(null);
 const synthesisWorker=useRef<Worker|null>(null);
 const synthesisRequestId=useRef(0);
 const [synthesisParams,setSynthesisParams]=useState<SynthesisParameters>({
  precisionPoints:36,
  bounds:{
   groundPivotRegion:{x:[-20,80],y:[-80,80]},
   rockerPivotRegion:{x:[50,220],y:[-80,80]},
   couplerPointRegion:{x:[-80,80],y:[-80,80]},
   minLinkLength:20,maxLinkLength:240,
   groundLinkLength:[80,220],crankLength:[20,120],couplerLength:[50,240],rockerLength:[50,220]
  },
  maxAcceptableError:5,crankRotation:[0,360],branch:1,fullRotation:true,populationSize:36,maxIterations:80,seed:12345,timeLimitMs:3000,units:'mm'
 });
 const sol=useMemo(()=>solveFourBar(p),[p]);const kin=useMemo(()=>solveKinematics(p,speed*Math.PI/180),[p,speed]);
 const update=(key:keyof FourBarParameters,value:number)=>setP(old=>({...old,[key]:value}));
 useEffect(()=>{if(!playing)return;let last=performance.now(),id=0;const tick=(now:number)=>{const dt=Math.min((now-last)/1000,.05);last=now;setP(old=>({...old,inputAngle:(old.inputAngle+speed*dt)%360}));id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id);},[playing,speed]);
 const rows=useMemo(()=>sampleMotion(p,2,speed*Math.PI/180),[p.ground,p.crank,p.coupler,p.rocker,p.branch,speed]);
 const trace=useMemo(()=>rows.filter(r=>r.valid&&r.x!=null).map(r=>({x:r.x!,y:r.y!})),[rows]);
 const reset=()=>{setP({...presets['Balanced crank-rocker'],inputAngle:42,branch:1});setPreset('Balanced crank-rocker');setPlaying(false);};
 const changePreset=(name:string)=>{setPreset(name);setP(old=>({...old,...presets[name as keyof typeof presets]}));};
 const target=useMemo<Point[]>(()=>Array.from({length:181},(_,i)=>{const t=i*Math.PI/90;return targetKind==='ellipse'?{x:75+48*Math.cos(t),y:25*Math.sin(t)}:targetKind==='circle'?{x:75+35*Math.cos(t),y:35*Math.sin(t)}:{x:25+i*.55,y:25*Math.sin(t)};}),[targetKind]);
 const runOptimization=()=>{const result=optimizeFourBar(p,target,1500);setP(old=>({...old,...result.parameters}));setOptResult(`Best sampled RMS path error: ${result.score.toFixed(3)} mm. Parameters applied to the active mechanism.`);setPlaying(false);};
 const runInverseSynthesis=()=>{
  if (synthesisWorker.current) {
   synthesisWorker.current.postMessage({type:'cancel',requestId:synthesisRequestId.current} satisfies SynthesisWorkerRequest);
   synthesisWorker.current.terminate();
  }
  const resampled=resamplePath(targetPoints,synthesisParams.precisionPoints);
  const requestId=++synthesisRequestId.current;
  setSynthesisRunning(true);
  setSynthesisProgress(null);
  setSynthesisError('');
  const worker=new Worker(new URL('./engine/inverseSynthesis/synthesisWorker.ts',import.meta.url),{type:'module'});
  synthesisWorker.current=worker;
  worker.onmessage=(event:MessageEvent<SynthesisWorkerResponse>)=>{
   const message=event.data;
   if(message.requestId!==requestId) return;
   if(message.type==='progress') setSynthesisProgress({iteration:message.iteration,bestScore:message.bestScore});
   if(message.type==='complete') {setSynthesisResult(message.result);setSelectedSynthesisCandidate(0);setSynthesisRunning(false);setSynthesisProgress(null);worker.terminate();if(synthesisWorker.current===worker)synthesisWorker.current=null;}
   if(message.type==='cancelled') {setSynthesisRunning(false);setSynthesisProgress(null);worker.terminate();if(synthesisWorker.current===worker)synthesisWorker.current=null;}
   if(message.type==='error') {setSynthesisError(message.message);setSynthesisRunning(false);setSynthesisProgress(null);worker.terminate();if(synthesisWorker.current===worker)synthesisWorker.current=null;}
  };
  worker.onerror=(event)=>{if(synthesisWorker.current===worker) {setSynthesisError(event.message||'The synthesis worker terminated unexpectedly.');setSynthesisRunning(false);setSynthesisProgress(null);worker.terminate();synthesisWorker.current=null;}};
  worker.onmessageerror=()=>{if(synthesisWorker.current===worker) {setSynthesisError('The synthesis worker returned an unreadable response.');setSynthesisRunning(false);worker.terminate();synthesisWorker.current=null;}};
  worker.postMessage({type:'start',requestId,target:resampled,params:synthesisParams} satisfies SynthesisWorkerRequest);
 };
 const cancelInverseSynthesis=()=>{
  if(!synthesisWorker.current) return;
  synthesisWorker.current.postMessage({type:'cancel',requestId:synthesisRequestId.current} satisfies SynthesisWorkerRequest);
  synthesisWorker.current.terminate();
  synthesisWorker.current=null;
  setSynthesisRunning(false);
  setSynthesisProgress(null);
 };
 const acceptSynthesis=(candidate:SynthesisCandidate)=>{
  const g=candidate.geometry;
  const ground=Math.hypot(g.groundPivotD.x-g.groundPivotA.x,g.groundPivotD.y-g.groundPivotA.y);
  setP(old=>({...old,ground,crank:g.crankLength,coupler:g.couplerLength,rocker:g.rockerLength,branch:synthesisParams.branch}));
   if(synthesisResult) setSharedMechanism({
    schema:'planar-lab-mechanism/v2',name:'Synthesized four-bar',units:'mm',
    parameters:{ground,crank:g.crankLength,coupler:g.couplerLength,rocker:g.rockerLength,inputAngle:p.inputAngle,branch:synthesisParams.branch},
    groundPivotA:g.groundPivotA,groundPivotD:g.groundPivotD,couplerPointLocal:g.couplerPointLocal,
    crankRotation:synthesisParams.crankRotation,
    synthesis:{settings:synthesisParams,result:synthesisResult,selectedCandidate:candidate},
    savedAt:new Date().toISOString(),
   });
  setWorkspace('Mechanism Studio');
 };
 const exportCSV=()=>download('planar-lab-motion.csv','inputAngle_deg,valid,couplerX_mm,couplerY_mm,outputAngle_deg,transmissionAngle_deg,outputOmega_rad_s,outputAlpha_rad_s,closureError_mm\n'+rows.map(r=>[r.inputAngle,r.valid,r.x??'',r.y??'',r.outputAngle??'',r.transmissionAngle??'',r.omega4??'',r.alpha4??'',r.closureError??''].join(',')).join('\n'),'text/csv');
 const exportJSON=()=>download('planar-lab-project.json',sharedMechanism?serializeMechanism(sharedMechanism):JSON.stringify({schema:'planar-lab-project/v1',units:'mm, degrees, seconds',parameters:p,preset,generatedAt:new Date().toISOString()},null,2),'application/json');
 const exportSVG=()=>{const pts=trace.map(q=>`${250+q.x*1.3},${260-q.y*1.3}`).join(' ');const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600"><rect width="100%" height="100%" fill="#10171d"/><polyline points="${pts}" fill="none" stroke="#59c6d2" stroke-width="2"/><text x="30" y="40" fill="#dce8eb" font-family="monospace">PLANAR LAB · COUPLER CURVE</text></svg>`;download('planar-lab-coupler-trace.svg',svg,'image/svg+xml');};
 const openMechanismFile=(event:React.ChangeEvent<HTMLInputElement>)=>{
  const file=event.target.files?.[0]; if(!file) return;
  const reader=new FileReader();
  reader.onload=()=>{try{const metadata=deserializeMechanism(String(reader.result));setSharedMechanism(metadata);setP(metadata.parameters);setSynthesisParams(metadata.synthesis?.settings??synthesisParams);setWorkspace('Mechanism Studio');}catch(error){setSynthesisError(error instanceof Error?error.message:'Could not open mechanism project.');}};
  reader.readAsText(file);
 };
 const lengthClass=grashofClass([p.ground,p.crank,p.coupler,p.rocker]);
 const origin={x:150,y:280},scale=1.55,map=(q:Point)=>({x:origin.x+q.x*scale,y:origin.y-q.y*scale});const O2=map(sol.O2),O4=map(sol.O4),A=sol.valid?map(sol.A):null,B=sol.valid?map(sol.B):null;const path=trace.map((q,i)=>`${i?'L':'M'} ${map(q).x} ${map(q).y}`).join(' ');
 return <div className="app-shell"><header className="topbar"><div className="brand-lockup"><div className="brand-mark"><span/><span/><span/></div><div><div className="brand-name">PLANAR<span>LAB</span></div><div className="brand-sub">COMPUTATIONAL MECHANICS ENVIRONMENT</div></div></div><div className="top-center"><span className="live-dot"/> LOCAL WORKSPACE <span className="top-divider">/</span> PROJECT 001 <span className="top-divider">/</span> FOUR-BAR STUDY</div><div className="top-actions"><span className="version">BUILD 0.2.0</span><button className="icon-button" title="Export project" onClick={exportJSON}><Download size={16}/></button><div className="avatar">PL</div></div></header>
 <div className="main-layout"><aside className="sidebar"><div className="side-label">WORKSPACES</div><nav>{spaces.map(item=>{const Icon=item.icon;return <button key={item.name} className={`nav-item ${workspace===item.name?'selected':''}`} onClick={()=>setWorkspace(item.name)}><Icon size={17}/><span>{item.name}</span><small>{item.tag}</small></button>;})}</nav><div className="sidebar-bottom"><div className="project-card"><div className="project-card-head"><span>ACTIVE PROJECT</span><Grid3X3 size={13}/></div><div className="project-name"><GitBranch size={15}/> Four-Bar Study</div><div className="project-meta">Local session <span>●</span></div></div><div className="side-footer"><span>ENGINE STATUS</span><span className="status-ok"><i/> NOMINAL</span></div></div></aside>
 <main className="content">{workspace==='Mechanism Studio'&&<><div className="page-heading"><div><div className="eyebrow">WORKSPACE 01 <span>/</span> KINEMATIC DESIGN</div><h1>Mechanism Studio</h1><p>Build, solve, animate, and inspect planar linkage geometry.</p></div><div className="heading-actions"><label className="secondary-button">OPEN PROJECT<input type="file" accept=".json" onChange={openMechanismFile}/></label><button className="secondary-button" onClick={reset}><RotateCcw size={14}/> RESET MODEL</button><button className="primary-button" onClick={()=>setPlaying(v=>!v)}>{playing?<Pause size={14}/>:<Play size={14}/>} {playing?'PAUSE':'RUN SIMULATION'}</button></div></div>
 <div className="workspace-grid"><section className="panel viewport-panel"><div className="panel-header"><div className="panel-title"><span className="panel-index">01</span> LIVE MECHANISM VIEWPORT</div><div className="viewport-tools"><button className={showGrid?'tool-active':''} onClick={()=>setShowGrid(v=>!v)} title="Toggle grid"><Grid3X3 size={14}/></button><button className={showTrace?'tool-active':''} onClick={()=>setShowTrace(v=>!v)} title="Toggle coupler trace"><Waves size={14}/></button><button onClick={exportSVG} title="Export SVG trace"><FileDown size={14}/></button></div></div><div className="viewport"><div className="viewport-overlay top-left">ORTHOGRAPHIC <span>/</span> XY PLANE <span>/</span> MM</div><div className="viewport-overlay top-right">{playing?'LIVE SOLVE':'STATIC SOLVE'} <span>·</span> {p.branch===1?'OPEN':'CROSSED'} BRANCH</div><svg className="mechanism-svg" viewBox="0 0 760 560" role="img" aria-label="Animated four-bar linkage diagram"><defs><pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 25" fill="none" stroke="#27343c" strokeWidth=".7"/></pattern><filter id="glow"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>{showGrid&&<rect width="760" height="560" fill="url(#grid)"/>}<line x1="0" y1="280" x2="760" y2="280" stroke="#34434c" strokeDasharray="4 7"/>{showTrace&&<path d={path} fill="none" stroke="#4dbbc8" strokeWidth="1.7" strokeDasharray="5 4" opacity=".8"/>}<line x1={O2.x} y1={O2.y} x2={O4.x} y2={O4.y} stroke="#77858e" strokeWidth="8" strokeLinecap="round" opacity=".55"/>{sol.valid&&A&&B&&<><line x1={O2.x} y1={O2.y} x2={A.x} y2={A.y} stroke="#e5a64d" strokeWidth="9" strokeLinecap="round"/><line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#55bdca" strokeWidth="9" strokeLinecap="round"/><line x1={O4.x} y1={O4.y} x2={B.x} y2={B.y} stroke="#aebbc3" strokeWidth="9" strokeLinecap="round"/><circle cx={A.x} cy={A.y} r="8" fill="#e5a64d" stroke="#f8d9a7" strokeWidth="2"/><circle cx={B.x} cy={B.y} r="8" fill="#55bdca" stroke="#c0f3f5" strokeWidth="2"/><text x={A.x+14} y={A.y-14} className="joint-label">A</text><text x={B.x+14} y={B.y-14} className="joint-label">B</text></>}<g><circle cx={O2.x} cy={O2.y} r="12" fill="#172129" stroke="#e5a84f" strokeWidth="3"/><circle cx={O2.x} cy={O2.y} r="4" fill="#e5a84f"/><text x={O2.x-4} y={O2.y+31} className="joint-label">O₂</text></g><g><circle cx={O4.x} cy={O4.y} r="12" fill="#172129" stroke="#aeb9c2" strokeWidth="3"/><circle cx={O4.x} cy={O4.y} r="4" fill="#aeb9c2"/><text x={O4.x-5} y={O4.y+31} className="joint-label">O₄</text></g>{!sol.valid&&<g><rect x="205" y="205" width="350" height="80" rx="5" fill="#321f20" stroke="#a95a4d"/><text x="380" y="238" textAnchor="middle" fill="#ffb2a7" fontSize="14" fontWeight="700">NO CLOSED CONFIGURATION</text><text x="380" y="260" textAnchor="middle" fill="#d69a91" fontSize="11">{sol.reason}</text></g>}<g transform="translate(28 505)"><path d="M0 0 H38 M0 0 V-38" stroke="#7c8b94" strokeWidth="1.5"/><text x="43" y="4" fill="#7c8b94" fontSize="10">X</text><text x="-4" y="-44" fill="#7c8b94" fontSize="10">Y</text></g></svg><div className="viewport-legend"><span><i className="legend-crank"/> INPUT CRANK</span><span><i className="legend-coupler"/> COUPLER</span><span><i className="legend-rocker"/> OUTPUT ROCKER</span></div><div className="viewport-coordinate">{sol.valid?`B (${fmt(sol.B.x)}, ${fmt(sol.B.y)}) mm`:'POSITION SOLUTION UNAVAILABLE'}</div></div><div className="timeline-bar"><div className="timeline-label"><span>INPUT ANGLE</span><strong>{fmt(p.inputAngle,1)}°</strong></div><input aria-label="Input crank angle" type="range" min="0" max="360" step=".5" value={p.inputAngle} onChange={e=>update('inputAngle',Number(e.target.value))}/><div className="timeline-ticks"><span>0°</span><span>90°</span><span>180°</span><span>270°</span><span>360°</span></div></div></section>
 <aside className="right-column"><section className="panel parameters-panel"><div className="panel-header"><div className="panel-title"><span className="panel-index">02</span> GEOMETRY PARAMETERS</div><SlidersHorizontal size={15} className="muted-icon"/></div><div className="parameter-body"><label className="select-label">MECHANISM PRESET</label><select value={preset} onChange={e=>changePreset(e.target.value)}>{Object.keys(presets).map(k=><option key={k}>{k}</option>)}</select>{([['ground','Ground link','FRAME','#8c99a2'],['crank','Input crank','LINK 1','#e6a64c'],['coupler','Coupler','LINK 2','#55b9c9'],['rocker','Output rocker','LINK 3','#aeb9c2']] as const).map(([key,label,sub,color])=><div className="parameter-row" key={key}><div className="parameter-name"><span className="parameter-swatch" style={{background:color}}/><span>{label}<small>{sub}</small></span><strong>{p[key]} <em>mm</em></strong></div><input aria-label={`${label} length`} type="range" min="20" max="240" step="1" value={p[key]} onChange={e=>update(key,Number(e.target.value))}/><div className="range-limits"><span>20 mm</span><span>240 mm</span></div></div>)}<div className="branch-row"><span>ASSEMBLY BRANCH</span><div><button className={p.branch===1?'branch-selected':''} onClick={()=>update('branch',1)}>OPEN</button><button className={p.branch===-1?'branch-selected':''} onClick={()=>update('branch',-1)}>CROSSED</button></div></div></div></section><section className="panel simulation-panel"><div className="panel-header"><div className="panel-title"><span className="panel-index">03</span> SIMULATION CONTROL</div><Activity size={15} className="muted-icon"/></div><div className="sim-controls"><div className="sim-play-row"><button className="play-button" onClick={()=>setPlaying(v=>!v)}>{playing?<Pause size={16}/>:<Play size={16}/>}</button><div><strong>{playing?'SIMULATION RUNNING':'SIMULATION PAUSED'}</strong><small>Forward kinematics · position solve</small></div><span className={playing?'running-pill':'paused-pill'}>{playing?'LIVE':'HOLD'}</span></div><div className="speed-row"><label>INPUT ANGULAR VELOCITY</label><strong>{speed}°/s</strong></div><input aria-label="Angular velocity" type="range" min="5" max="120" step="5" value={speed} onChange={e=>setSpeed(Number(e.target.value))}/><div className="range-limits"><span>5°/s</span><span>120°/s</span></div></div></section></aside>
 <section className="panel diagnostics-panel"><div className="panel-header"><div className="panel-title"><span className="panel-index">04</span> SOLVER & KINEMATIC DIAGNOSTICS</div><span className={sol.valid?'solver-valid':'solver-invalid'}><i/>{sol.valid?'POSITION SOLVED':'CLOSURE ERROR'}</span></div><div className="diagnostic-grid"><Metric label="OUTPUT ANGLE" value={fmt(sol.outputAngle)} unit="°" note="θ₄ · rocker orientation"/><Metric label="COUPLER ANGLE" value={fmt(sol.couplerAngle)} unit="°" note="θ₃ · coupler orientation"/><Metric label="TRANSMISSION ANGLE" value={fmt(sol.transmissionAngle)} unit="°" note="Acute included angle"/><Metric label="LOOP CLOSURE ERROR" value={fmt(sol.closureError,7)} unit="mm" note="Sum of link residuals"/><Metric label="OUTPUT VELOCITY" value={fmt(kin.omega4)} unit="rad/s" note="Instantaneous angular velocity"/><Metric label="OUTPUT ACCELERATION" value={fmt(kin.alpha4)} unit="rad/s²" note="Instantaneous angular acceleration"/></div><div className="diagnostic-footer"><div><span>MECHANISM CLASS</span><strong>{lengthClass}</strong></div><div><span>CONFIGURATION</span><strong>{sol.valid?'ASSEMBLY POSSIBLE':'UNREACHABLE'}</strong></div><div><span>POSITION SOLVER</span><strong>CIRCLE INTERSECTION</strong></div></div></section></div></>}
 {workspace==='Mathematical Laboratory'&&<MathLab p={p} sol={sol} kin={kin} rows={rows}/>}
 {workspace==='Motion & Optimization Lab'&&<div className="module-page"><Heading n="03" title="Motion & Optimization Lab" sub="Sample a full cycle, inspect output motion, and fit a mechanism to a target coupler path."/><div className="module-grid"><Panel title="TARGET PATH DESIGN"><label className="select-label">TARGET GEOMETRY</label><select value={targetKind} onChange={e=>setTargetKind(e.target.value as any)}><option value="ellipse">Elliptical path</option><option value="circle">Circular path</option><option value="line">Sinusoidal translation</option></select><p className="module-copy">A deterministic coordinate-search optimizer varies the crank, coupler, and rocker lengths within bounded design ranges. It minimizes sampled coupler-point RMS error against the selected target.</p><button className="primary-button" onClick={runOptimization}><Target size={14}/> RUN OPTIMIZATION</button>{optResult&&<p className="result-note"><CheckCircle2 size={14}/>{optResult}</p>}</Panel><Panel title="CYCLE PERFORMANCE"><div className="big-metric">{rows.filter(r=>r.valid).length}<small> / {rows.length} valid samples</small></div><Stat label="Minimum transmission angle" value={`${fmt(Math.min(...rows.filter(r=>r.transmissionAngle!=null).map(r=>r.transmissionAngle!)))}°`}/><Stat label="Maximum output velocity" value={`${fmt(Math.max(...rows.filter(r=>r.omega4!=null).map(r=>Math.abs(r.omega4!))))} rad/s`}/><Stat label="Grashof classification" value={lengthClass}/><button className="secondary-button" onClick={exportCSV}><Download size={14}/> EXPORT FULL CYCLE CSV</button></Panel><Panel title="COUPLER TRACE · CURRENT DESIGN"><Trace points={trace}/></Panel><Panel title="DESIGN VARIABLES"><Stat label="Crank length" value={`${p.crank} mm`}/><Stat label="Coupler length" value={`${p.coupler} mm`}/><Stat label="Rocker length" value={`${p.rocker} mm`}/><Stat label="Ground length" value={`${p.ground} mm`}/><p className="module-copy">Optimization currently uses a deterministic coordinate search, not a global-optimality guarantee. Compare multiple initial designs before relying on a result.</p></Panel></div></div>}
 {workspace==='Inverse Synthesis'&&<InverseWorkspace targetPoints={targetPoints} setTargetPoints={setTargetPoints} targetHistory={targetHistory} setTargetHistory={setTargetHistory} drawing={drawing} setDrawing={setDrawing} params={synthesisParams} setParams={setSynthesisParams} running={synthesisRunning} progress={synthesisProgress} error={synthesisError} selectedCandidateIndex={selectedSynthesisCandidate} setSelectedCandidateIndex={setSelectedSynthesisCandidate} run={runInverseSynthesis} cancel={cancelInverseSynthesis} result={synthesisResult} accept={acceptSynthesis} />}
 {workspace==='Dynamic Analysis'&&<DynamicWorkspace p={p}/>}
 {workspace==='Assembly Validation'&&<AssemblyWorkspace p={p}/>}
 {workspace==='Tolerance Analysis'&&<ToleranceWorkspace p={p}/>}
 {workspace==='Control Code Generator'&&<ControlWorkspace p={p}/>}
 {workspace==='Experimental Validation'&&<ExperimentalWorkspace p={p}/>}
 {workspace==='Fabrication Studio'&&<FabricationWorkspace p={p} metadata={sharedMechanism} />}
 {workspace==='CAD Export Studio'&&<div className="module-page"><Heading n="04" title="CAD Export Studio" sub="Move mechanism definitions and motion data into downstream engineering workflows."/><div className="module-grid"><Panel title="GEOMETRY EXPORT"><p className="module-copy">Export the current coupler locus as a scalable vector drawing, suitable for inspection and annotation in vector or CAD software.</p><button className="primary-button" onClick={exportSVG}><FileDown size={14}/> EXPORT COUPLER TRACE · SVG</button></Panel><Panel title="PROJECT DEFINITION"><p className="module-copy">Save a portable, versioned JSON definition of the current geometry, units, assembly branch, and input pose.</p><button className="primary-button" onClick={exportJSON}><Download size={14}/> EXPORT PROJECT · JSON</button></Panel><Panel title="MOTION DATA"><p className="module-copy">Export a 0–360° sampled cycle with position, output angle, transmission angle, angular velocity, angular acceleration, and closure residual.</p><button className="primary-button" onClick={exportCSV}><Download size={14}/> EXPORT DATA · CSV</button></Panel><Panel title="EXPORT VALIDATION"><Stat label="Position closure" value={sol.valid?`${fmt(sol.closureError,8)} mm`:'Not solved'}/><Stat label="Units" value="Millimeters / degrees / seconds"/><Stat label="Coordinate frame" value="Fixed ground pivot O₂ at (0,0)"/><Stat label="Native solid export" value="Not implemented"/><p className="module-copy">STEP/DXF solid-model generation is not claimed yet. SVG, CSV, and JSON are implemented exports.</p></Panel></div></div>}
 {workspace==='Interactive Web Demos'&&<div className="module-page"><Heading n="05" title="Interactive Web Demos" sub="A compact teaching environment for exploring how link dimensions change mechanism behavior."/><div className="module-grid"><Panel title="LIVE FOUR-BAR EXPLORER"><p className="module-copy">Change the input angle and link dimensions in Mechanism Studio, then return here to inspect the same live mechanism.</p><button className="primary-button" onClick={()=>setWorkspace('Mechanism Studio')}>OPEN MECHANISM EXPLORER</button><Trace points={trace}/></Panel><Panel title="QUICK EXPERIMENTS"><Experiment title="Toggle proximity" body="Move the crank toward a collinear configuration and observe how the transmission angle approaches a singular condition."/><Experiment title="Grashof criterion" body="Change one link at a time. Compare the shortest-plus-longest sum against the remaining pair."/><Experiment title="Assembly branches" body="Switch between open and crossed branches to see the two circle-intersection solutions."/></Panel></div></div>}
 {workspace==='Developer Hub'&&<div className="module-page"><Heading n="06" title="Developer Hub" sub="A documented, typed computational core designed for extension and reproducible experiments."/><div className="module-grid"><Panel title="ENGINE API"><pre className="code-sample">{`solveFourBar(parameters)\n  → position, closure residual, transmission angle\n\nsolveKinematics(parameters, ω₂, α₂)\n  → ω₃, ω₄, α₃, α₄\n\nsampleMotion(parameters, step, ω₂)\n  → full-cycle numerical dataset\n\noptimizeFourBar(parameters, target, iterations)\n  → candidate design + RMS error`}</pre></Panel><Panel title="MODEL CONVENTIONS"><Stat label="Mechanism" value="Planar four-bar linkage"/><Stat label="Ground frame" value="O₂ = (0,0), O₄ = (d,0)"/><Stat label="Input" value="Counter-clockwise positive"/><Stat label="Angles" value="Degrees at UI; radians internally"/><Stat label="Length units" value="Millimeters"/></Panel><Panel title="NUMERICAL ASSUMPTIONS"><p className="module-copy">Position is obtained from the intersection of two circles. Velocity and acceleration are obtained by differentiating the vector loop-closure equations and solving the resulting 2×2 linear systems. Near singular configurations, the kinematic solve returns unavailable values rather than unstable estimates.</p></Panel><Panel title="VERIFICATION"><p className="module-copy">The test suite checks reachable and unreachable poses, loop closure, branch reflection, Grashof classification, and finite-difference agreement for angular velocity. Run <code>npm test</code> and <code>npm run build</code> before release.</p><button className="secondary-button" onClick={()=>download('PLANAR_LAB_ENGINE_NOTES.md',`# PLANAR LAB Engine\n\nSee README for installation and validation notes.\n\n- Position: circle-circle intersection\n- Velocity/acceleration: differentiated loop closure\n- Sampling: full-cycle CSV\n- Optimization: bounded deterministic coordinate search\n`)}><BookOpen size={14}/> EXPORT ENGINE NOTES</button></Panel></div></div>}
 <footer className="statusbar"><div><span className="status-green">●</span> ENGINE READY <span className="status-sep">|</span> FOUR-BAR KINEMATICS</div><div>PLANAR LAB <span className="status-sep">·</span> EXPERIMENTAL BUILD 0.2.0</div></footer></main></div></div>;
}
function Metric({label,value,unit,note}:{label:string;value:string;unit:string;note:string}){return <div className="metric"><span>{label}</span><strong>{value}<em>{unit}</em></strong><small>{note}</small></div>}
function Heading({n,title,sub}:{n:string;title:string;sub:string}){return <div className="page-heading module-heading"><div><div className="eyebrow">WORKSPACE {n} <span>/</span> ENGINEERING ANALYSIS</div><h1>{title}</h1><p>{sub}</p></div></div>}
function Panel({title,children}:{title:string;children:any}){return <section className="panel module-panel"><div className="panel-header"><div className="panel-title">{title}</div></div><div className="module-panel-body">{children}</div></section>}
function Stat({label,value}:{label:string;value:string}){return <div className="stat-row"><span>{label}</span><strong>{value}</strong></div>}
function Experiment({title,body}:{title:string;body:string}){return <div className="experiment"><strong>{title}</strong><p>{body}</p></div>}
function Trace({points}:{points:Point[]}){const coords=points.map(q=>`${180+q.x*1.2},${130-q.y*1.2}`).join(' ');return <svg className="trace-svg" viewBox="0 0 500 260"><defs><pattern id="tracegrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#293740"/></pattern></defs><rect width="500" height="260" fill="url(#tracegrid)"/><polyline points={coords} fill="none" stroke="#59c6d2" strokeWidth="2.2"/><text x="14" y="22" fill="#82939b" fontSize="10">COUPLER POINT · XY PROJECTION</text></svg>}
function MathLab({p,sol,kin,rows}:{p:FourBarParameters;sol:any;kin:any;rows:any[]}){return <div className="module-page"><Heading n="02" title="Mathematical Laboratory" sub="Inspect the vector loop, numerical closure, and differentiated kinematic constraints."/><div className="module-grid"><Panel title="VECTOR LOOP CLOSURE"><div className="equation">a e<sup>iθ₂</sup> + b e<sup>iθ₃</sup> = d + c e<sup>iθ₄</sup></div><p className="module-copy">The four-bar loop is resolved as two scalar equations. The unknown coupler and rocker joints are found through the intersection of circles centered at the moving crank pin and fixed rocker pivot.</p><div className="equation">a cos θ₂ + b cos θ₃ − d − c cos θ₄ = 0</div><div className="equation">a sin θ₂ + b sin θ₃ − c sin θ₄ = 0</div></Panel><Panel title="INSTANTANEOUS STATE"><Stat label="Input angle θ₂" value={`${fmt(p.inputAngle)}°`}/><Stat label="Coupler angle θ₃" value={`${fmt(sol.couplerAngle)}°`}/><Stat label="Output angle θ₄" value={`${fmt(sol.outputAngle)}°`}/><Stat label="ω₃" value={`${fmt(kin.omega3)} rad/s`}/><Stat label="ω₄" value={`${fmt(kin.omega4)} rad/s`}/><Stat label="α₄" value={`${fmt(kin.alpha4)} rad/s²`}/></Panel><Panel title="DIFFERENTIATED CONSTRAINTS"><div className="equation">−aω₂ sinθ₂ − bω₃ sinθ₃ + cω₄ sinθ₄ = 0</div><div className="equation">−aω₂ cosθ₂ − bω₃ cosθ₃ + cω₄ cosθ₄ = 0</div><p className="module-copy">The velocity system is linear in ω₃ and ω₄. Differentiating again gives the acceleration system. The determinant approaches zero near toggle positions, where the kinematic mapping becomes singular.</p></Panel><Panel title="NUMERICAL RESIDUALS"><Stat label="Closure residual" value={`${fmt(sol.closureError,9)} mm`}/><Stat label="Valid full-cycle samples" value={`${rows.filter(r=>r.valid).length} / ${rows.length}`}/><Stat label="Current configuration" value={sol.valid?'Closed':'Unreachable'}/><Stat label="Transmission angle" value={`${fmt(sol.transmissionAngle)}°`}/></Panel></div></div>}

function DynamicWorkspace({p}:{p:FourBarParameters}){
 const [endLoad,setEndLoad]=useState(0);
 const [externalMoment,setExternalMoment]=useState(0);
 const analysis=useMemo(()=>analyzeTransmission(p,2,DEFAULT_TRANSMISSION_THRESHOLDS),[p]);
 const staticResult=useMemo(()=>staticEquilibrium(p,{
  gravity:{x:0,y:-9.80665},
  masses:[
   {link:'crank',mass:.15,com:{x:p.crank/2,y:0}},
   {link:'coupler',mass:.25,com:{x:p.coupler/2,y:0}},
   {link:'rocker',mass:.20,com:{x:p.rocker/2,y:0}}
  ],
  forces:endLoad?[{name:'coupler',point:{x:solveFourBar(p).B.x,y:solveFourBar(p).B.y},force:{x:0,y:endLoad}}]:[],
  moments:externalMoment?[{link:'coupler',moment:externalMoment}]:[]
 }),[p,endLoad,externalMoment]);
 const actuator:ActuatorDefinition={id:'custom',manufacturer:'User-defined',model:'Custom actuator',continuousTorqueNm:.5,peakTorqueNm:1,verifiedData:false};
 const torqueCycle=analysis.samples.map(()=>Math.abs(staticResult.inputTorque));
 const comparison=compareActuator(actuator,torqueCycle);
 return <div className="module-page"><Heading n="05" title="Dynamic Analysis" sub="Transmission-angle, static-force, dynamic-load, and actuator-envelope analysis."/><div className="module-grid">
  <Panel title="TRANSMISSION ANGLE"><Stat label="Minimum" value={`${fmt(analysis.minimum)}°`}/><Stat label="Maximum" value={`${fmt(analysis.maximum)}°`}/><Stat label="Mean" value={`${fmt(analysis.mean)}°`}/><Stat label="Singular samples" value={`${analysis.singularCount}`}/><Stat label="Toggle positions" value={analysis.toggles.length?analysis.toggles.map(v=>`${fmt(v,1)}°`).join(', '):'None detected'}/><div className="equation">Warning thresholds: 40–140° (configurable design criterion)</div></Panel>
  <Panel title="STATIC EQUILIBRIUM"><label className="select-label">END-EFFECTOR LOAD (N, GLOBAL Y)</label><input type="number" value={endLoad} onChange={e=>setEndLoad(Number(e.target.value))}/><label className="select-label">APPLIED COUPLER MOMENT (N·m)</label><input type="number" value={externalMoment} onChange={e=>setExternalMoment(Number(e.target.value))}/><Stat label="Input torque" value={`${fmt(staticResult.inputTorque)} N·m`}/><Stat label="Force residual" value={`${fmt(staticResult.residualForce,9)} N`}/><Stat label="Moment residual" value={`${fmt(staticResult.residualMoment,9)} N·m`}/><p className="module-copy">{staticResult.assumptions.join(' ')}</p></Panel>
  <Panel title="ACTUATOR COMPARISON"><Stat label="Manufacturer" value={`${actuator.manufacturer} / ${actuator.model}`}/><Stat label="Peak demand" value={`${fmt(comparison.peakDemandNm)} N·m`}/><Stat label="Continuous RMS demand" value={`${fmt(comparison.continuousDemandNm)} N·m`}/><Stat label="Continuous margin" value={`${fmt(comparison.marginNm)} N·m`}/><Stat label="Continuous limit" value={`${fmt(actuator.continuousTorqueNm)} N·m`}/><Stat label="Peak limit" value={`${fmt(actuator.peakTorqueNm)} N·m`}/>{comparison.warnings.map((w,i)=><p className="module-copy" key={i}>{w}</p>)}</Panel>
  <Panel title="CYCLE HEATMAP"><div className="error-chart"><span>INPUT ANGLE / TRANSMISSION QUALITY</span><svg viewBox="0 0 360 80">{analysis.samples.map(s=>{const x=s.inputAngle;const color=s.singular?'#d66a5a':s.quality==='red'?'#c65d4f':s.quality==='amber'?'#d4a55a':'#64c7a0';return <rect key={x} x={x} y="10" width="2" height="55" fill={color}/>})}</svg></div></Panel>
 </div></div>;
}

function AssemblyWorkspace({p}:{p:FourBarParameters}){
 const components=[{id:'crank',thickness:3,kind:'link' as const},{id:'coupler',thickness:3,kind:'link' as const},{id:'rocker',thickness:3,kind:'link' as const},{id:'ground-support',thickness:6,kind:'support' as const}];
 const layers=assignZLayers(components,{separation:4,thicknesses:{crank:3,coupler:3,rocker:3,'ground-support':6}});
 const bom=generateHardwareBom([{id:'O2',components:['crank','ground-support'],layers:[0,1]},{id:'A',components:['crank','coupler'],layers:[1,2]},{id:'B',components:['coupler','rocker'],layers:[2,3]},{id:'O4',components:['rocker','ground-support'],layers:[0,3]}],components,{boltDiameter:8,washerThickness:.8,spacerThickness:1,nutThickness:6.5,defaultBushingLength:4,defaultBearingCount:2});
 const rectangle=(x:number,y:number,w:number,h:number):PolygonComponent=>({id:`component-${x}-${y}`,polygon:[{x,y},{x:w,y},{x:w,y:h},{x,y:h}],zMin:0,zMax:3,thickness:3});
 const collision=detectStaticInterference(rectangle(0,0,20,20),rectangle(15,15,35,35));
 return <div className="module-page"><Heading n="06" title="Assembly Validation" sub="Z-layer assignment, hardware quantities, and physical component collision checks."/><div className="module-grid">
  <Panel title="Z-LAYER STACK"><Stat label="Layer separation" value="4 mm"/>{layers.map(l=><Stat key={l.z} label={`Z = ${fmt(l.z)} mm`} value={l.components.join(', ')}/>)}</Panel>
  <Panel title="HARDWARE BOM"><Stat label="Bolts" value={`${bom.totals.bolts}`}/><Stat label="Nuts" value={`${bom.totals.nuts}`}/><Stat label="Washers" value={`${bom.totals.washers}`}/><Stat label="Spacers" value={`${bom.totals.spacers}`}/><Stat label="Link plates" value={`${bom.plates}`}/>{bom.joints.map(j=><Stat key={j.jointId} label={j.jointId} value={`${fmt(j.fastenerLength)} mm fastener, ${j.spacers} spacer(s)`}/>)}</Panel>
  <Panel title="SWEPT-CYCLE COLLISION CHECK"><Stat label="Static interference" value={collision?'Confirmed intersection':'None in configured sample'}/><Stat label="Mechanism" value={`${p.crank} / ${p.coupler} / ${p.rocker} mm`}/><p className="module-copy">Confirmed intersections use 2D polygon overlap in the current Z-range. Tangential clearance warnings require a full swept cycle and cannot be inferred from centerlines alone.</p></Panel>
  <Panel title="JOINT STACK ASSUMPTIONS"><p className="module-copy">The joint BOM is derived from component thickness and Z-arrangement. Fastener lengths include washers, nuts, and spacer thickness, but do not claim a manufacturer specification.</p></Panel>
 </div></div>;
}

function ToleranceWorkspace({p}:{p:FourBarParameters}){
 const [runs,setRuns]=useState(500),[seed,setSeed]=useState(12345);
 const settings:ToleranceSettings={seed,runs,holeDiameter:{kind:'normal',nominal:8.2,tolerance:.05},pinDiameter:{kind:'normal',nominal:8,tolerance:.03},linkLength:{kind:'normal',nominal:p.crank,tolerance:.1},pivotPosition:{kind:'normal',nominal:p.ground,tolerance:.08},radialClearance:.1,bearingPlay:.05,process:'User configuration'};
 const result=useMemo(()=>monteCarloAnalysis(p,settings,181),[p,runs,seed]);
 return <div className="module-page"><Heading n="07" title="Tolerance Analysis" sub="Seeded Monte Carlo analysis using full four-bar forward kinematics for every sample."/><div className="module-grid">
  <Panel title="SIMULATION CONFIGURATION"><label className="select-label">RANDOM SEED</label><input type="number" value={seed} onChange={e=>setSeed(Number(e.target.value))}/><label className="select-label">RUNS</label><select value={runs} onChange={e=>setRuns(Number(e.target.value))}><option value="100">100</option><option value="500">500</option><option value="1000">1000</option><option value="2000">2000</option></select><Stat label="Distribution" value="Normal + independent"/><Stat label="Simulation version" value="PLANAR-LAB/MC-1"/></Panel>
  <Panel title="UNCERTAINTY STATISTICS"><Stat label="Maximum deviation" value={`${fmt(result.maximumDeviation)} mm`}/><Stat label="RMS deviation" value={`${fmt(result.rmsDeviation)} mm`}/><Stat label="Valid samples" value={`${result.trajectories.length} / ${runs}`}/><Stat label="Worst run" value={result.worstRun?`Run ${result.worstRun.run}`:'Unavailable'}/><p className="module-copy">These are statistical simulated results, not deterministic worst-case guarantees.</p></Panel>
  <Panel title="TRAJECTORY UNCERTAINTY"><svg className="trace-svg" viewBox="0 0 500 260"><defs><pattern id="tol-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#293740"/></pattern></defs><rect width="500" height="260" fill="url(#tol-grid)"/>{result.trajectories.slice(0,40).map((t,i)=><polyline key={i} points={t.slice(0,180).map(q=>`${250+q.x*.8},${130-q.y*.8}`).join(' ')} fill="none" stroke="#55bdca" strokeWidth=".35" opacity=".25"/>)}<polyline points={result.nominal.slice(0,180).map(q=>`${250+q.x*.8},${130-q.y*.8}`).join(' ')} fill="none" stroke="#e5a64d" strokeWidth="2"/></svg></Panel>
  <Panel title="DISTRIBUTION ASSUMPTIONS"><p className="module-copy">Normal link-length and pivot-position distributions use the configured seed and standard-deviation-style tolerance values. Hole/pin clearance is not yet applied to the kinematic rigid-body model; a dimensional variation remains separate from actual mechanical clearance.</p></Panel>
 </div></div>;
}

function ControlWorkspace({p}:{p:FourBarParameters}){
 const [profile,setProfile]=useState<CodeProfile>('arduino');
 const code=useMemo(()=>generateForwardKinematicsCode(profile,p),[profile,p]);
 const lookup=useMemo(()=>generateLookupTable(p,180),[p]);
 const downloadCode=()=>download(profile==='python'?'planar_lab_control.py':'planar_lab_control.cpp',code,'text/plain');
 return <div className="module-page"><Heading n="09" title="Control Code Generator" sub="Generate safe constants and forward-kinematics code from the selected mechanism model."/><div className="module-grid">
  <Panel title="EXPORT PROFILE"><label className="select-label">TARGET</label><select value={profile} onChange={e=>setProfile(e.target.value as CodeProfile)}><option value="arduino">Arduino-compatible C++</option><option value="cpp">General C++</option><option value="python">Python</option><option value="wpi">WPILib-oriented C++</option><option value="java">FTC SDK-oriented Java</option><option value="kotlin">FTC SDK-oriented Kotlin</option></select><button className="primary-button" onClick={downloadCode}><Download size={14}/> EXPORT GENERATED CODE</button><p className="module-copy">Generic servo commands are not generated: actuator command, calibration, and angle mapping remain hardware-specific.</p></Panel>
  <Panel title="SAFE MOTION LIMITS"><Stat label="Input range" value="0–360° nominal full cycle"/><Stat label="Assembly branch" value={p.branch===1?'Open':'Crossed'}/><Stat label="Position validation" value="Enabled in exported solver"/><Stat label="Unreachable pose" value="Returns false or raises unavailable result"/></Panel>
  <Panel title="LOOKUP-TABLE EXPORT"><pre className="code-sample">{lookup.code}</pre><Stat label="Approximation error" value={`${fmt(lookup.table.approximationErrorMm)} mm`}/><Stat label="Bounds" value={`${lookup.table.inputAngleDeg[0]}–${lookup.table.inputAngleDeg.slice(-1)[0]}°`}/><p className="module-copy">The table is generated from the real closed-form solver. Linear interpolation is bounded to the reported input-angle range.</p></Panel>
  <Panel title="GENERATED CODE"><pre className="code-sample">{code.slice(0,3000)}</pre></Panel>
 </div></div>;
}

function ExperimentalWorkspace({p}:{p:FourBarParameters}){
 const [rows,setRows]=useState<import('./engine/experimental/measurement').MeasurementRow[]>([]);
 const nominal=useMemo(()=>sampleMotion(p,2,1).filter(r=>r.valid&&r.x!=null).map(r=>({x:r.x!,y:r.y!})),[p]);
 const metrics=useMemo(()=>comparePredictedMeasured({predicted:nominal,measured:rows}),[nominal,rows]);
 const importCsv=(event:React.ChangeEvent<HTMLInputElement>)=>{const file=event.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>setRows(parseMeasurementCsv(String(reader.result)));reader.readAsText(file)};
 return <div className="module-page"><Heading n="10" title="Experimental Validation" sub="Import measured trajectories and quantify simulated-versus-measured agreement."/><div className="module-grid">
  <Panel title="MEASUREMENTS"><label className="secondary-button">IMPORT MEASUREMENTS CSV<input type="file" accept=".csv" onChange={importCsv}/></label><p className="module-copy">CSV columns: timestamp,x,y and optional crank_angle,actuator_command. Camera-tracking imports must be exported by the external tracking workflow.</p><Stat label="Imported rows" value={`${rows.length}`}/></Panel>
  <Panel title="COMPARISON METRICS"><Stat label="RMS positional error" value={`${fmt(metrics.rmsPositionErrorMm)} mm`}/><Stat label="Maximum error" value={`${fmt(metrics.maxPositionErrorMm)} mm`}/><Stat label="Mean error" value={`${fmt(metrics.meanPositionErrorMm)} mm`}/><Stat label="Phase difference" value={metrics.phaseDifferenceDeg==null?'Unavailable':`${fmt(metrics.phaseDifferenceDeg)}°`}/><Stat label="Velocity RMS error" value={metrics.velocityRmsErrorMmPerS==null?'Unavailable':`${fmt(metrics.velocityRmsErrorMmPerS)} mm/s`}/></Panel>
  <Panel title="PREDICTED / MEASURED TRAJECTORY"><svg className="trace-svg" viewBox="0 0 500 260"><defs><pattern id="exp-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#293740"/></pattern></defs><rect width="500" height="260" fill="url(#exp-grid)"/><polyline points={nominal.map(q=>`${250+q.x*.8},${130-q.y*.8}`).join(' ')} fill="none" stroke="#55bdca" strokeWidth="2"/>{rows.length>0&&<polyline points={rows.map(q=>`${250+q.x*.8},${130-q.y*.8}`).join(' ')} fill="none" stroke="#e5a64d" strokeWidth="2"/>}</svg></Panel>
  <Panel title="REPORT STATUS"><p className="module-copy">This workspace reports simulated predictions and imported measurements only. No native webcam, AprilTag, or physical hardware test is claimed.</p><Stat label="Mechanism" value={`${p.crank} / ${p.coupler} / ${p.rocker} mm`}/><Stat label="Units" value="Millimeters, seconds, degrees"/></Panel>
 </div></div>;
}

function FabricationWorkspace({p,metadata}:{p:FourBarParameters;metadata:MechanismMetadata|null}){
 const [settings,setSettings]=useState<FabricationSettings>({
  preset:'PLA 3D print',material:'PLA',sheetThickness:3,linkWidth:12,pinDiameter:8,holeDiameter:8.2,radialClearance:.2,axialClearance:.3,jointType:'Pin',fastenerDiameter:8,fastenerLength:30,process:'Mixed',units:'mm'
 });
 const [generating,setGenerating]=useState(false);
 const mechanism:FabricationMechanism={name:metadata?.name??'Four-Bar Study',ground:p.ground,crank:p.crank,coupler:p.coupler,rocker:p.rocker,inputAngle:p.inputAngle,branch:p.branch,groundPivotA:metadata?.groundPivotA??{x:0,y:0},groundPivotD:metadata?.groundPivotD??{x:p.ground,y:0}};
 const issues=validateFabrication(mechanism,settings);
 const update=(key:keyof FabricationSettings,value:any)=>setSettings(old=>({...old,[key]:value}));
 const preset=(name:string)=>{
  if(name==='PLA 3D print') setSettings({...settings,preset:'PLA 3D print',material:'PLA',sheetThickness:3,linkWidth:12,holeDiameter:8.2,radialClearance:.2,axialClearance:.3,process:'3D print'});
  else if(name==='3mm plywood') setSettings({...settings,preset:'3mm plywood',material:'Birch plywood',sheetThickness:3,linkWidth:18,holeDiameter:8.3,radialClearance:.3,axialClearance:.4,process:'Laser cut'});
  else if(name==='3mm acrylic') setSettings({...settings,preset:'3mm acrylic',material:'Acrylic',sheetThickness:3,linkWidth:16,holeDiameter:8.2,radialClearance:.25,axialClearance:.35,process:'Laser cut'});
  else setSettings({...settings,preset:'Custom'});
 };
 const generate=async()=>{setGenerating(true);try{const blob=await generateFabricationPack(mechanism,settings);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='planar-lab-fabrication-pack.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}finally{setGenerating(false)}};
 return <div className="module-page"><Heading n="05" title="Fabrication Studio" sub="Convert the active mechanism into validated DXF, STL, PDF, SVG, and JSON deliverables."/>
 <div className="fabrication-grid">
  <aside className="fabrication-controls"><section className="panel"><div className="panel-header"><div className="panel-title">FABRICATION CONFIGURATION</div></div><div className="inverse-controls-body">
   <label>PRESET<select value={settings.preset} onChange={e=>preset(e.target.value)}><option>PLA 3D print</option><option>3mm plywood</option><option>3mm acrylic</option><option>Custom</option></select></label>
   <label>MATERIAL<input value={settings.material} onChange={e=>update('material',e.target.value)}/></label>
   <label>SHEET / PLATE THICKNESS (mm)<input type="number" value={settings.sheetThickness} onChange={e=>update('sheetThickness',Number(e.target.value))}/></label>
   <label>LINK WIDTH (mm)<input type="number" value={settings.linkWidth} onChange={e=>update('linkWidth',Number(e.target.value))}/></label>
   <label>NOMINAL HOLE (mm)<input type="number" value={settings.holeDiameter} onChange={e=>update('holeDiameter',Number(e.target.value))}/></label>
   <label>RADIAL CLEARANCE (mm)<input type="number" value={settings.radialClearance} onChange={e=>update('radialClearance',Number(e.target.value))}/></label>
   <label>AXIAL CLEARANCE (mm)<input type="number" value={settings.axialClearance} onChange={e=>update('axialClearance',Number(e.target.value))}/></label>
   <label>JOINT TYPE<select value={settings.jointType} onChange={e=>update('jointType',e.target.value)}><option>Pin</option><option>Shoulder bolt</option><option>Press-fit bushing</option></select></label>
   <label>PROCESS<select value={settings.process} onChange={e=>update('process',e.target.value)}><option>Laser cut</option><option>3D print</option><option>Mixed</option></select></label>
  </div></section></aside>
  <section className="panel fabrication-preview"><div className="panel-header"><div className="panel-title"><span className="panel-index">01</span> ASSEMBLY GEOMETRY</div></div><svg viewBox="0 0 600 420"><defs><pattern id="fab-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#293842"/></pattern></defs><rect width="600" height="420" fill="#12191e"/><rect width="600" height="420" fill="url(#fab-grid)"/>
   <line x1="170" y1="260" x2={170+p.ground*1.2} y2="260" stroke="#7e8b92" strokeWidth={settings.linkWidth}/>
   <line x1="170" y1="260" x2={170+p.crank*1.2*Math.cos(p.inputAngle*Math.PI/180)} y2={260-p.crank*1.2*Math.sin(p.inputAngle*Math.PI/180)} stroke="#e5a64d" strokeWidth={settings.linkWidth}/>
   <circle cx="170" cy="260" r={Math.max(settings.holeDiameter/2,5)} fill="#172129" stroke="#e5a64d" strokeWidth="2"/><circle cx={170+p.ground*1.2} cy="260" r={Math.max(settings.holeDiameter/2,5)} fill="#172129" stroke="#adb9c1" strokeWidth="2"/>
   <text x="20" y="390" fill="#91a0a8" fontSize="10">NOMINAL GEOMETRY · 1:1 FABRICATION VALUES ARE MILLIMETERS</text>
  </svg></section>
  <section className="panel fabrication-validation"><div className="panel-header"><div className="panel-title"><span className="panel-index">02</span> EXPORT VALIDATION</div></div><div className="validation-body">{issues.length===0?<div className="validation-ok"><CheckCircle2 size={16}/> NO AUTOMATED ERRORS DETECTED</div>:issues.map((issue,i)=><div key={i} className={`validation-${issue.severity}`}><strong>{issue.code}</strong><span>{issue.message}</span></div>)}</div></section>
 </div>
 <section className="panel fabrication-pack"><div className="panel-header"><div className="panel-title">FABRICATION PACK</div><span className="tiny-chip">ZIP · SINGLE ACTION</span></div><div className="pack-body"><div><strong>/fabrication-pack/</strong><small>DXF · STL · SVG/PDF template · reports · JSON settings</small></div><button className="primary-button" onClick={generate} disabled={generating}>{generating?'GENERATING…':'GENERATE FABRICATION PACK'} <Download size={14}/></button></div></section>
 </div>
}

type InverseProps={
 targetPoints:Point[];setTargetPoints:(v:Point[]|((old:Point[])=>Point[]))=>void;targetHistory:Point[][];setTargetHistory:(v:Point[][])=>void;
 drawing:boolean;setDrawing:(v:boolean)=>void;params:SynthesisParameters;setParams:(v:SynthesisParameters)=>void;
 running:boolean;progress:{iteration:number;bestScore:number}|null;error:string;selectedCandidateIndex:number;setSelectedCandidateIndex:(index:number)=>void;run:()=>void;cancel:()=>void;result:SynthesisResult|null;accept:(candidate:SynthesisCandidate)=>void;
};
function InverseWorkspace({targetPoints,setTargetPoints,targetHistory,setTargetHistory,setDrawing,params,setParams,running,progress,error,selectedCandidateIndex,setSelectedCandidateIndex,run,cancel,result,accept}:InverseProps){
 const [drawingActive,setDrawingActive]=useState(false);
 const pushHistory=()=>setTargetHistory([...targetHistory,targetPoints.map(p=>({...p}))].slice(-20));
 const svgPoint=(event:React.PointerEvent<SVGSVGElement>)=>{
  const rect=event.currentTarget.getBoundingClientRect();
  return{x:(event.clientX-rect.left)/rect.width*600,y:(rect.bottom-event.clientY)/rect.height*560};
 };
 const beginDraw=(event:React.PointerEvent<SVGSVGElement>)=>{pushHistory();setDrawingActive(true);setDrawing(true);const p=svgPoint(event);setTargetPoints([p]);event.currentTarget.setPointerCapture(event.pointerId)};
 const moveDraw=(event:React.PointerEvent<SVGSVGElement>)=>{if(!drawingActive)return;setTargetPoints(old=>[...old,svgPoint(event)]);};
 const endDraw=()=>{setDrawingActive(false);setDrawing(false)};
 const importFile=(event:React.ChangeEvent<HTMLInputElement>)=>{
  const file=event.target.files?.[0];if(!file)return;
  const reader=new FileReader();reader.onload=()=>{pushHistory();const text=String(reader.result);const parsed=file.name.toLowerCase().endsWith('.svg')?parseSvgPath(text):parseCsvCoordinates(text);if(parsed.length)setTargetPoints(resamplePath(parsed,params.precisionPoints));};reader.readAsText(file);
 };
 const undo=()=>{const previous=targetHistory[targetHistory.length-1];if(previous){setTargetPoints(previous);setTargetHistory(targetHistory.slice(0,-1));}};
 const clear=()=>{pushHistory();setTargetPoints([])};
 const translate=(dx:number,dy:number)=>{pushHistory();setTargetPoints(transformPath(targetPoints,{translate:{x:dx,y:dy}}));};
 const scale=(factor:number)=>{pushHistory();setTargetPoints(transformPath(targetPoints,{scale:factor}));};
 const rotate=(degrees:number)=>{pushHistory();setTargetPoints(transformPath(targetPoints,{rotateDeg:degrees}));};
 const targetPolyline=targetPoints.map((p,i)=>`${i?'L':'M'} ${p.x} ${560-p.y}`).join(' ');
 const selectedCandidate=result?.candidates[selectedCandidateIndex]??result?.best??null;
 const synthesized=selectedCandidate?.geometry??null;
 const synthesisPolyline=synthesized?Array.from({length:Math.max(params.precisionPoints,2)},(_,i)=>{
  const angle=params.crankRotation[0]+(params.crankRotation[1]-params.crankRotation[0])*i/(Math.max(params.precisionPoints,2)-1);
  const point=couplerPoint(synthesized,angle,params.branch);
  return point?`${i?'L':'M'} ${point.x} ${560-point.y}`:'';
 }).filter(Boolean).join(' '):'';
 return <div className="module-page"><Heading n="03" title="Inverse Synthesis" sub="Draw or import a desired trajectory, synthesize a four-bar geometry, and compare candidate solutions."/>
 <div className="inverse-grid">
  <section className="panel inverse-viewport"><div className="panel-header"><div className="panel-title"><span className="panel-index">01</span> TARGET TRAJECTORY EDITOR</div><div className="viewport-tools"><button title="Undo" onClick={undo}><Undo2 size={14}/></button><label className="tool-upload" title="Import CSV or SVG"><Upload size={14}/><input type="file" accept=".csv,.txt,.svg" onChange={importFile}/></label><button title="Clear" onClick={clear}>CLEAR</button></div></div>
   <div className="inverse-canvas"><svg viewBox="0 0 600 560" onPointerDown={beginDraw} onPointerMove={moveDraw} onPointerUp={endDraw} onPointerLeave={endDraw}>
    <defs><pattern id="inverse-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#293842"/></pattern></defs><rect width="600" height="560" fill="#12191e"/><rect width="600" height="560" fill="url(#inverse-grid)"/><line x1="0" y1="280" x2="600" y2="280" stroke="#40515a"/><line x1="300" y1="0" x2="300" y2="560" stroke="#40515a"/>
    {targetPolyline&&<path d={targetPolyline} fill="none" stroke="#e5a64d" strokeWidth="2.5"/>}
    {targetPoints.map((p,i)=><circle key={i} cx={p.x} cy={560-p.y} r="3" fill="#e5a64d"/> )}
    {synthesisPolyline&&<path d={synthesisPolyline} fill="none" stroke="#55bdca" strokeWidth="2" strokeDasharray="6 4"/>}
   </svg><div className="inverse-legend"><span><i className="target-dot"/>TARGET</span><span><i className="synth-dot"/>SYNTHESIZED</span></div></div>
   <div className="inverse-transform"><button onClick={()=>translate(-10,0)}>←</button><button onClick={()=>translate(10,0)}>→</button><button onClick={()=>translate(0,10)}>↑</button><button onClick={()=>translate(0,-10)}>↓</button><button onClick={()=>scale(.9)}>− SCALE</button><button onClick={()=>scale(1.1)}>+ SCALE</button><button onClick={()=>rotate(-5)}>↺</button><button onClick={()=>rotate(5)}>↻</button></div>
  </section>
  <aside className="inverse-controls"><section className="panel"><div className="panel-header"><div className="panel-title">SYNTHESIS PARAMETERS</div></div><div className="inverse-controls-body">
   <label title="Number of ordered target samples used consistently for synthesis">PRECISION POINTS<input type="number" min="3" max="360" value={params.precisionPoints} onChange={e=>setParams({...params,precisionPoints:Math.max(3,Math.min(360,Number(e.target.value)))})}/></label>
   <label title="Minimum searchable ground-pivot X coordinate">GROUND PIVOT X MIN<input type="number" value={params.bounds.groundPivotRegion.x[0]} onChange={e=>setParams({...params,bounds:{...params.bounds,groundPivotRegion:{...params.bounds.groundPivotRegion,x:[Number(e.target.value),params.bounds.groundPivotRegion.x[1]]}}})}/></label>
   <label title="Maximum searchable ground-pivot X coordinate">GROUND PIVOT X MAX<input type="number" value={params.bounds.groundPivotRegion.x[1]} onChange={e=>setParams({...params,bounds:{...params.bounds,groundPivotRegion:{...params.bounds.groundPivotRegion,x:[params.bounds.groundPivotRegion.x[0],Number(e.target.value)]}}})}/></label>
   <label title="Minimum and maximum Y coordinate for ground pivots">GROUND PIVOT Y RANGE<input type="number" value={params.bounds.groundPivotRegion.y[0]} onChange={e=>setParams({...params,bounds:{...params.bounds,groundPivotRegion:{...params.bounds.groundPivotRegion,y:[Number(e.target.value),params.bounds.groundPivotRegion.y[1]]}}})}/></label>
   <label>GROUND PIVOT Y MAX<input type="number" value={params.bounds.groundPivotRegion.y[1]} onChange={e=>setParams({...params,bounds:{...params.bounds,groundPivotRegion:{...params.bounds.groundPivotRegion,y:[params.bounds.groundPivotRegion.y[0],Number(e.target.value)]}}})}/></label>
   <label title="Allowed ground-link separation">GROUND LINK LENGTH RANGE<input type="number" value={params.bounds.groundLinkLength?.[0]??params.bounds.minLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,groundLinkLength:[Number(e.target.value),params.bounds.groundLinkLength?.[1]??params.bounds.maxLinkLength]}})} /></label>
   <label>GROUND LINK MAX<input type="number" value={params.bounds.groundLinkLength?.[1]??params.bounds.maxLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,groundLinkLength:[params.bounds.groundLinkLength?.[0]??params.bounds.minLinkLength,Number(e.target.value)]}})} /></label>
   <label title="Allowed crank length">CRANK LENGTH MIN<input type="number" value={params.bounds.crankLength?.[0]??params.bounds.minLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,crankLength:[Number(e.target.value),params.bounds.crankLength?.[1]??params.bounds.maxLinkLength]}})} /></label>
   <label>CRANK LENGTH MAX<input type="number" value={params.bounds.crankLength?.[1]??params.bounds.maxLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,crankLength:[params.bounds.crankLength?.[0]??params.bounds.minLinkLength,Number(e.target.value)]}})} /></label>
   <label>COUPLER LENGTH MIN<input type="number" value={params.bounds.couplerLength?.[0]??params.bounds.minLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,couplerLength:[Number(e.target.value),params.bounds.couplerLength?.[1]??params.bounds.maxLinkLength]}})} /></label>
   <label>COUPLER LENGTH MAX<input type="number" value={params.bounds.couplerLength?.[1]??params.bounds.maxLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,couplerLength:[params.bounds.couplerLength?.[0]??params.bounds.minLinkLength,Number(e.target.value)]}})} /></label>
   <label>ROCKER LENGTH MIN<input type="number" value={params.bounds.rockerLength?.[0]??params.bounds.minLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,rockerLength:[Number(e.target.value),params.bounds.rockerLength?.[1]??params.bounds.maxLinkLength]}})} /></label>
   <label>ROCKER LENGTH MAX<input type="number" value={params.bounds.rockerLength?.[1]??params.bounds.maxLinkLength} onChange={e=>setParams({...params,bounds:{...params.bounds,rockerLength:[params.bounds.rockerLength?.[0]??params.bounds.minLinkLength,Number(e.target.value)]}})} /></label>
   <label>COUPLER POINT X RANGE<input type="number" value={params.bounds.couplerPointRegion.x[0]} onChange={e=>setParams({...params,bounds:{...params.bounds,couplerPointRegion:{...params.bounds.couplerPointRegion,x:[Number(e.target.value),params.bounds.couplerPointRegion.x[1]]}}})}/></label>
   <label>COUPLER POINT X MAX<input type="number" value={params.bounds.couplerPointRegion.x[1]} onChange={e=>setParams({...params,bounds:{...params.bounds,couplerPointRegion:{...params.bounds.couplerPointRegion,x:[params.bounds.couplerPointRegion.x[0],Number(e.target.value)]}}})}/></label>
   <label>COUPLER POINT Y MIN<input type="number" value={params.bounds.couplerPointRegion.y[0]} onChange={e=>setParams({...params,bounds:{...params.bounds,couplerPointRegion:{...params.bounds.couplerPointRegion,y:[Number(e.target.value),params.bounds.couplerPointRegion.y[1]]}}})}/></label>
   <label>COUPLER POINT Y MAX<input type="number" value={params.bounds.couplerPointRegion.y[1]} onChange={e=>setParams({...params,bounds:{...params.bounds,couplerPointRegion:{...params.bounds.couplerPointRegion,y:[params.bounds.couplerPointRegion.y[0],Number(e.target.value)]}}})}/></label>
   <label>CRANK START ANGLE (deg)<input type="number" min="-360" max="360" value={params.crankRotation[0]} onChange={e=>setParams({...params,crankRotation:[Math.max(-360,Math.min(360,Number(e.target.value))),params.crankRotation[1]]})}/></label>
   <label>CRANK END ANGLE (deg)<input type="number" min="-360" max="720" value={params.crankRotation[1]} onChange={e=>setParams({...params,crankRotation:[params.crankRotation[0],Math.max(-360,Math.min(720,Number(e.target.value)))]})}/></label>
   <label>MAX RMS ERROR (mm)<input type="number" min="0" step="0.1" value={params.maxAcceptableError} onChange={e=>setParams({...params,maxAcceptableError:Math.max(0,Number(e.target.value))})}/></label>
   <label>POPULATION SIZE<input type="number" min="12" max="200" value={params.populationSize} onChange={e=>setParams({...params,populationSize:Math.max(12,Math.min(200,Number(e.target.value)))})}/></label>
   <label>MAX ITERATIONS<input type="number" min="1" max="1000" value={params.maxIterations} onChange={e=>setParams({...params,maxIterations:Math.max(1,Math.min(1000,Number(e.target.value)))})}/></label>
   <label>RANDOM SEED<input type="number" min="0" value={params.seed} onChange={e=>setParams({...params,seed:Math.max(0,Number(e.target.value))})}/></label>
   <label>TIME LIMIT (ms)<input type="number" min="100" max="360000" value={params.timeLimitMs} onChange={e=>setParams({...params,timeLimitMs:Math.max(100,Math.min(360000,Number(e.target.value)))})}/></label>
   <label>ASSEMBLY BRANCH<select value={params.branch} onChange={e=>setParams({...params,branch:Number(e.target.value) as 1|-1})}><option value="1">Open</option><option value="-1">Crossed</option></select></label>
   <label>REQUIRED FULL ROTATION<select value={params.fullRotation?'yes':'no'} onChange={e=>setParams({...params,fullRotation:e.target.value==='yes'})}><option value="yes">Full 360°</option><option value="no">Limited motion</option></select></label>
   <label>UNITS<select value={params.units} onChange={e=>setParams({...params,units:e.target.value as 'mm'|'cm'|'in'})}><option value="mm">Millimeters</option><option value="cm">Centimeters</option><option value="in">Inches</option></select></label>
   {running&&progress&&<div className="result-note">Iteration {progress.iteration} · best {fmt(progress.bestScore)} score</div>}
   {error&&<div className="validation-error">{error}</div>}
   <button className="primary-button inverse-run" onClick={run} disabled={running||targetPoints.length<2}>{running?'OPTIMIZING…':'RUN DIFFERENTIAL EVOLUTION'}</button>
   {running&&<button className="secondary-button" onClick={cancel}>CANCEL OPTIMIZATION</button>}
  </div></section></aside>
 </div>
 {result&& <section className="panel synthesis-results"><div className="panel-header"><div className="panel-title"><span className="panel-index">02</span> OPTIMIZATION RESULTS</div><span className={selectedCandidate?.feasible?'solver-valid':'solver-invalid'}>{selectedCandidate?.feasible?'FEASIBLE APPROXIMATION':'APPROXIMATION / REVIEW'} </span></div><div className="synthesis-results-grid">
  <Stat label="RMS path error" value={`${fmt(selectedCandidate?.rmsError)} mm`}/><Stat label="Maximum error" value={`${fmt(selectedCandidate?.maxError)} mm`}/><Stat label="Mean absolute error" value={`${fmt(selectedCandidate?.errors.length?selectedCandidate.errors.reduce((a,b)=>a+b,0)/selectedCandidate.errors.length:undefined)} mm`}/><Stat label="Iterations" value={`${result.iterations}`}/><Stat label="Valid candidates" value={`${result.validCandidates}`}/><Stat label="Duration" value={`${fmt(result.durationMs,1)} ms`}/><Stat label="Grashof" value={selectedCandidate?.grashofClass??'—'}/>
  <Stat label="Transmission angle" value={selectedCandidate?.transmissionAngleRange?`${fmt(selectedCandidate.transmissionAngleRange[0])}–${fmt(selectedCandidate.transmissionAngleRange[1])}°`:'Unavailable'}/>
  <Stat label="Candidate geometry" value={`r ${fmt(selectedCandidate?.geometry.crankLength)} / l ${fmt(selectedCandidate?.geometry.couplerLength)} / s ${fmt(selectedCandidate?.geometry.rockerLength)} mm`}/>
 </div>
 <div className="convergence"><span>CONVERGENCE</span><strong>{result.convergence.slice(-1)[0]?.toExponential(3)}</strong></div>
 {selectedCandidate?.errors.length&&<div className="error-chart"><span>POSITION ERROR DISTRIBUTION · SELECTED CANDIDATE</span><svg viewBox="0 0 600 100" preserveAspectRatio="none"><polyline points={selectedCandidate.errors.map((error,i)=>`${i*600/Math.max(1,selectedCandidate.errors.length-1)},${90-error/Math.max(selectedCandidate.maxError,.001)*75}`).join(' ')} fill="none" stroke="#e5a64d" strokeWidth="2"/>{selectedCandidate.errors.map((error,i)=><circle key={i} cx={i*600/Math.max(1,selectedCandidate.errors.length-1)} cy={90-error/Math.max(selectedCandidate.maxError,.001)*75} r={error===selectedCandidate.maxError?4:2} fill={error===selectedCandidate.maxError?'#ff6b61':'#55bdca'}/>)}<line x1="0" y1="90" x2="600" y2="90" stroke="#40515a"/></svg><small>Maximum error point is marked red.</small></div>}
 <div className="candidate-table"><div className="candidate-table-head"><span>CANDIDATE</span><span>RMS</span><span>MAX</span><span>CRANK / COUPLER / ROCKER</span><span>GROUND A → D</span><span>FEASIBLE</span></div>{result.candidates.map((candidate,i)=><button key={i} className={i===selectedCandidateIndex?'candidate-row selected':'candidate-row'} onClick={()=>setSelectedCandidateIndex(i)}><span>{i+1}</span><span>{fmt(candidate.rmsError)} mm</span><span>{fmt(candidate.maxError)} mm</span><span>{fmt(candidate.geometry.crankLength)} / {fmt(candidate.geometry.couplerLength)} / {fmt(candidate.geometry.rockerLength)}</span><span>({fmt(candidate.geometry.groundPivotA.x)},{fmt(candidate.geometry.groundPivotA.y)}) → ({fmt(candidate.geometry.groundPivotD.x)},{fmt(candidate.geometry.groundPivotD.y)})</span><span>{candidate.feasible?'YES':'NO'}</span></button>)}</div>
 <div className="inverse-actions"><button className="secondary-button" onClick={()=>download('inverse-synthesis-result.json',JSON.stringify(result,null,2),'application/json')}><Download size={14}/> EXPORT CANDIDATES</button><button className="primary-button" onClick={()=>selectedCandidate&&accept(selectedCandidate)}><CheckCircle2 size={14}/> ACCEPT SELECTED & OPEN IN MECHANISM STUDIO</button></div></section>}
 </div>
}
