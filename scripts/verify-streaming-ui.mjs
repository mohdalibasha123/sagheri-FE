import assert from 'node:assert/strict';
// Isolated browser contract fixtures; no real Mux playback or backend mutations.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

const profile = await mkdtemp(join(tmpdir(),'sagheri-mux-ui-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank',
],{ stdio:'ignore' });
let socket, sequence = 0;
const pending = new Map(), errors = [], requests = [], starts = [];
let owner = true, others = true, displaced = false, videoStatus = 'READY';
const user = { id:'fixture-user',fullName:'Test Customer',email:'fixture@example.com',roles:['CUSTOMER'],permissions:[],createdAt:'' };
const course = { courseId:'fixture-course',slug:'fixture-course',titleAr:'كورس اختبار المشاهدة',titleEn:'Playback test course',progressPercent:30,accessStatus:'COMPLETED',grantedAt:'2026-11-04T12:00:00',completedAt:null,
  lessons:[{ lessonId:'fixture-lesson',status:'IN_PROGRESS',progressPercent:30,watchedSeconds:120,lastPositionSeconds:120,lastAccessedAt:null,completedAt:null }] };
const lesson = { id:'fixture-lesson',titleAr:'الدرس الأول',titleEn:'First lesson',durationMinutes:20,preview:false };
const snapshot = { schemaVersion:1,generatedAt:'',source:'browser-fixture',courses:[{id:course.courseId,slug:course.slug,titleAr:course.titleAr,titleEn:course.titleEn,descriptionAr:'',priceAmount:10,currency:'JOD',lessons:[lesson]}],cmsPages:[],specialists:[],faqs:[],reviews:[],consultationTypes:[],siteSettings:[] };
const envelope = data => ({ success:true,data });
const waiting = () => ({ leaseId:'fixture-lease',lessonId:lesson.id,state:'WAITING',availableAt:new Date(Date.now()+90000).toISOString(),leaseExpiresAt:new Date(Date.now()+45000).toISOString(),playbackId:null,playbackToken:null,thumbnailToken:null,storyboardToken:null,drmToken:null,tokenExpiresAt:null,heartbeatSeconds:10,renewAfterSeconds:30 });
function authScript(role='CUSTOMER',language='ar') {
  const value = { ...user,roles:[role],permissions:role==='ADMIN'?['LESSONS_MANAGE','COURSES_MANAGE']:[] };
  return `localStorage.setItem('sagheri_current_user',${JSON.stringify(JSON.stringify(value))});localStorage.setItem('sagheri_access_token','fixture-access');localStorage.setItem('sagheri_refresh_token','fixture-refresh');localStorage.setItem('sagheri_session_id','session-current');localStorage.setItem('sagheri_language','${language}');`;
}
async function until(check) {
  for(let i=0;i<220;i++){const value=await check();if(value)return value;await delay(100);}
  throw new Error('Browser condition timed out');
}
function send(method,params={}) {
  return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>reject(new Error('Timeout '+method)),15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
}
async function evaluate(expression) {
  const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails)throw new Error(JSON.stringify(response.exceptionDetails));return response.result.value;
}
async function route(path) { await send('Page.navigate',{url:'http://localhost:4200'+path}); }
async function shot(name) {
  await evaluate('document.fonts.ready.then(()=>true)');await delay(400);
  assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,'No horizontal overflow');
  const response=await send('Page.captureScreenshot',{format:'png'});
  await writeFile(`tmp/mux-ui-screenshots/${name}.png`,Buffer.from(response.data,'base64'));
}
async function fulfill(params) {
  const request=params.request, url=new URL(request.url), path=url.pathname.replace('/api/v1','');
  requests.push({method:request.method,path});
  let status=200, data=null;
  if(path==='/cms/static-content-snapshot')data=snapshot;
  else if(path==='/admin/courses')data=snapshot.courses;
  else if(path==='/user/courses')data=[course];
  else if(path==='/user/courses/fixture-course')data=course;
  else if(path==='/courses/fixture-course/lessons')data=[lesson];
  else if(path==='/user/sessions'&&request.method==='GET') data={currentSessionId:'session-current',streamingOwner:owner,code:owner?'STREAMING_ALLOWED':'STREAMING_TAKEN_OVER',sessions:[
    {id:'session-current',ipAddress:'127.0.0.1',device:'Current browser',location:null,locationSource:'UNAVAILABLE',createdAt:'2026-11-04T12:00:00',lastSeenAt:'2026-11-04T12:05:00',expiresAt:'2026-12-04T12:00:00',current:true,streamingOwner:owner},
    ...(others?[{id:'session-other',ipAddress:'192.0.2.1',device:'Browser <script>untrusted</script>',location:'JO',locationSource:'TRUSTED_PROXY_COUNTRY',createdAt:'2026-11-04T11:00:00',lastSeenAt:null,expiresAt:'2026-12-04T11:00:00',current:false,streamingOwner:!owner}]:[])]};
  else if(path==='/user/sessions'&&request.method==='DELETE'){others=false;owner=true;}
  else if(path.startsWith('/user/sessions/')&&request.method==='DELETE')data=null;
  else if(path.endsWith('/playback')&&request.method==='POST'){
    const body=JSON.parse(request.postData);starts.push(body);assert.match(body.clientId,/^[\da-f-]{36}$/);
    displaced=!body.takeover;if(body.takeover)owner=true;data=waiting();
  } else if(path.endsWith('/heartbeat')){
    if(displaced){owner=false;status=409;data={code:'STREAMING_TAKEN_OVER',message:'Playback moved'};}else data=waiting();
  } else if(path.startsWith('/user/playback/')&&request.method==='DELETE')data=null;
  else if(path.endsWith('/progress'))data=course.lessons[0];
  else if(path.endsWith('/video/upload')){status=503;data={code:'VIDEO_UNAVAILABLE',message:'Video upload is currently unavailable.'};}
  else if(path.endsWith('/video/reconcile'))data={lessonId:lesson.id,status:'PREPARING',drmProtected:true};
  else if(path.endsWith('/video'))data={lessonId:lesson.id,status:videoStatus,drmProtected:true};
  else if(path==='/auth/logout')data=null;
  else {status=404;data={code:'NOT_FOUND',message:'Fixture route unavailable'};}
  await send('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}],body:Buffer.from(JSON.stringify(status>=400?{success:false,...data}:envelope(data))).toString('base64')});
}
try {
  const port=await until(async()=>{try{return(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch{return null;}});
  const tabs=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
  socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=({data})=>{const message=JSON.parse(data);
    if(message.method==='Fetch.requestPaused')void fulfill(message.params).catch(error=>errors.push(error.message));
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);
    if(!message.id)return;const task=pending.get(message.id);if(!task)return;clearTimeout(task.timer);pending.delete(message.id);message.error?task.reject(new Error(message.error.message)):task.resolve(message.result);
  };
  await send('Page.enable');await send('Runtime.enable');
  await send('Fetch.enable',{patterns:[{urlPattern:'*api/v1/*'}]});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://localhost:4200'&&!sessionStorage.getItem('fixture-boot')){${authScript()}sessionStorage.setItem('fixture-boot','yes');}`});
  await mkdir('tmp/mux-ui-screenshots',{recursive:true});
  await route('/user/my-courses');await until(()=>evaluate(`document.querySelectorAll('.course-list article').length===1`));
  for(const [width,language] of [[390,'ar'],[1440,'en']]) {
    owner=true;others=true;displaced=false;videoStatus='READY';starts.length=0;
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
    await evaluate(authScript('CUSTOMER',language));await route('/user/my-courses');
    await until(()=>evaluate(`document.documentElement.lang==='${language}'&&document.querySelectorAll('.course-list article').length===1`));await shot(`${width}-${language}-library`);
    await evaluate(`document.querySelector('.course-list article a').click()`);
    await until(()=>evaluate(`!!document.querySelector('.player-state button')`));
    await evaluate(`document.querySelector('.player-state button').click()`);
    await until(()=>evaluate(`!!document.querySelector('.player-state strong')`));
    assert.equal(await evaluate(`document.querySelectorAll('mux-player').length`),0);
    await shot(`${width}-${language}-waiting`);
    await until(()=>evaluate(`!!document.querySelector('.takeover-dialog')`));await shot(`${width}-${language}-takeover`);
    assert.equal(starts.length,1);assert.equal(starts[0].takeover,false);
    await evaluate(`document.querySelector('.takeover-dialog .dismiss').click()`);
    await until(()=>evaluate(`!document.querySelector('.takeover-dialog')`));
    assert.equal(await evaluate(`document.querySelectorAll('mux-player').length`),0);
    await evaluate(`document.querySelector('.player-state button').click()`);
    await until(()=>evaluate(`!!document.querySelector('.takeover-dialog .actions button')`));
    await evaluate(`document.querySelector('.takeover-dialog .actions button').click()`);
    await until(()=>evaluate(`!!document.querySelector('.player-state strong')`));
    assert.equal(starts.length,2);assert.equal(starts[1].takeover,true);assert.notEqual(starts[0].clientId,starts[1].clientId);
    const trigger=`[...document.querySelectorAll('.account-trigger')].find(el=>el.getBoundingClientRect().width>0)`;
    await evaluate(`(${trigger}).click()`);await until(()=>evaluate(`!!document.querySelector('.account-panel a[href="/user/sessions"]')`));
    await evaluate(`document.querySelector('.account-panel a[href="/user/sessions"]').click()`);
    await until(()=>evaluate(`document.querySelectorAll('.session-row').length===2`));
    assert.equal(await evaluate(`document.querySelectorAll('.session-row script').length`),0);await shot(`${width}-${language}-sessions`);
    await evaluate(`document.querySelector('.session-actions button').click()`);await until(()=>evaluate(`!!document.querySelector('.confirmation')`));
    await evaluate(`document.querySelector('.confirmation button').click()`);await until(()=>evaluate(`document.querySelectorAll('.session-row').length===1`));
    await evaluate(`document.querySelector('.session-row button').click()`);await until(()=>evaluate(`!!document.querySelector('.confirmation')`));
    await evaluate(`document.querySelector('.confirmation button').click()`);await until(()=>evaluate(`location.pathname==='/auth/login'&&!!document.querySelector('form')`));
    assert.equal(await evaluate(`localStorage.getItem('sagheri_access_token')`),null);
    await evaluate(authScript('ADMIN',language));await route('/admin/lesson-videos');
    await until(()=>evaluate(`document.querySelectorAll('.video-admin select option').length>=3`));
    await evaluate(`{const s=document.querySelector('.video-admin select');s.value='fixture-course';s.dispatchEvent(new Event('change',{bubbles:true}));}`);
    await until(()=>evaluate(`document.querySelectorAll('.video-admin select')[1]?.options.length===2`));
    await evaluate(`{const s=document.querySelectorAll('.video-admin select')[1];s.value='fixture-lesson';s.dispatchEvent(new Event('change',{bubbles:true}));}`);
    await until(()=>evaluate(`!!document.querySelector('.drm')`));await shot(`${width}-${language}-admin-ready`);
    await evaluate(`document.querySelector('.video-actions button').click()`);await until(()=>evaluate(`!!document.querySelector('.replace-confirm')`));
    await evaluate(`document.querySelector('.replace-confirm button').click()`);await until(()=>evaluate(`!!document.querySelector('.video-admin .error')`));
    await shot(`${width}-${language}-admin-disabled`);
    videoStatus='BLOCKED';await evaluate(`document.querySelector('.status-row .icon').click()`);
    await until(()=>evaluate(`document.querySelector('.status-row h2').textContent.includes('${language==='ar'?'محظور':'Blocked'}')`));
    await shot(`${width}-${language}-admin-blocked`);
    console.log(JSON.stringify({width,language,waiting:true,takeover:true,explicitResume:true,sessions:true,revocation:true,adminStates:true}));
  }
  assert.deepEqual(errors,[]);console.log('Browser contract fixtures passed; real Mux media/DRM was not exercised.');
} finally {
  for(const task of pending.values())clearTimeout(task.timer);socket?.close();chrome.kill();
}
