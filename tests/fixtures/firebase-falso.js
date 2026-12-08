// Firebase simulado para las pruebas del portal: cuenta lecturas y escrituras
// y puede fallar a proposito (window.__FAIL_WRITES). Nunca toca la red.
const LAT=40; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
window.__fbStats={reads:0,writes:0,calls:[]};
const DB=window.__FAKE_DB;
export function initializeApp(){return {};}
export function getAuth(){return fakeAuth;} export function initializeAuth(){return fakeAuth;}
const user={uid:'dueno1',email:'mate@x.com'};
const fakeAuth={currentUser:user,languageCode:'es'};
export function onAuthStateChanged(a,cb){setTimeout(()=>cb(window.__NOAUTH?null:user),0);return ()=>{};}
export const signInWithEmailAndPassword=async()=>({user}); export const signOut=async()=>{};
export const createUserWithEmailAndPassword=async(a,email)=>{if(email==='ya@x.com'){const e=new Error('x');e.code='auth/email-already-in-use';throw e;}window.__created=email;return {user:{uid:'n1',email}}};
export const sendPasswordResetEmail=async()=>{}; export const updatePassword=async()=>{if(window.__FAIL_AUTH){const e=new Error('x');e.code=window.__FAIL_AUTH;throw e;}window.__passCambiada=true;};
export const EmailAuthProvider={credential(){}}; export const reauthenticateWithCredential=async()=>{};
export class GoogleAuthProvider{setCustomParameters(){}}
export const signInWithPopup=async()=>({user}); export const linkWithPopup=async()=>({}); export const deleteUser=async()=>{};
export const getAdditionalUserInfo=()=>({}); export const signInWithRedirect=async()=>{}; export const getRedirectResult=async()=>null;
export const sendEmailVerification=async()=>{}; export const fetchSignInMethodsForEmail=async()=>[];
export const inMemoryPersistence={}; export const browserPopupRedirectResolver={}; export const browserSessionPersistence={};
export function getFirestore(){return {};}
export function collection(db,c){return {c};} export function doc(db,c,id){return {c,id};}
export function documentId(){return '__id';} export function where(f,op,v){return {f,op,v};}
export function query(col,...w){return {c:col.c,w};}
function docsOf(c){return Object.entries(DB[c]||{});}
export async function getDocs(q){await sleep(LAT);let d=docsOf(q.c);
  if(q.w){q.w.forEach(w=>{d=d.filter(([id,v])=>{const x=w.f==='__id'?id:(v||{})[w.f];return w.op==='>='?x>=w.v:w.op==='>'?x>w.v:x<=w.v;})})}
  window.__fbStats.reads+=Math.max(1,d.length);window.__fbStats.calls.push('getDocs '+q.c+' '+d.length);
  return {forEach(f){d.forEach(([id,v])=>f({id,data:()=>JSON.parse(JSON.stringify(v))}))}};}
export async function getDoc(r){await sleep(LAT);window.__fbStats.reads++;window.__fbStats.calls.push('getDoc '+r.c+'/'+r.id);
  const v=(DB[r.c]||{})[r.id];return {id:r.id,exists:()=>!!v,data:()=>JSON.parse(JSON.stringify(v||{}))};}
export async function setDoc(r,data){await sleep(LAT);if(window.__FAIL_WRITES){const e=new Error('x');e.code='unavailable';throw e;}window.__fbStats.writes++;window.__fbStats.calls.push('setDoc '+r.c+'/'+r.id);(DB[r.c]=DB[r.c]||{})[r.id]=data;}
export async function updateDoc(r,data){await sleep(LAT);if(window.__FAIL_WRITES){const e=new Error('x');e.code='unavailable';throw e;}window.__fbStats.writes++;window.__fbStats.calls.push('updateDoc '+r.c+'/'+r.id+' '+Object.keys(data).join(','));if(!DB[r.c]||!DB[r.c][r.id]){const e=new Error('nf');e.code='not-found';throw e;}Object.entries(data).forEach(([k,v])=>{const ps=k.split('.');let o=DB[r.c][r.id];ps.slice(0,-1).forEach(p=>{o=o[p]=o[p]||{};});o[ps[ps.length-1]]=v;});}
export async function deleteDoc(r){await sleep(LAT);window.__fbStats.writes++;delete DB[r.c][r.id];}
export function writeBatch(){const ops=[];return {set(r,d){ops.push([r,d])},async commit(){await sleep(LAT);ops.forEach(([r,d])=>{window.__fbStats.writes++;(DB[r.c]=DB[r.c]||{})[r.id]=d})}};}
