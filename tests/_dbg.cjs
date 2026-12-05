// Pruebas del portal con Firebase simulado: node tests/portal.cjs
// No se conecta a Firebase ni escribe datos reales.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const FAKE=fs.readFileSync(path.join(__dirname,'fixtures','firebase-falso.js'),'utf8');
let passed=0;

function datos(){
  const DB={usuarios:{},pagos:{},asistencia:{},colecciones:{multas:{items:[]},anuncios:{items:[]},materiales:{items:[]}},
    config:{general:{cicloNombre:'Prueba'}},postulaciones:{},bitacora:{}};
  DB.usuarios.dueno1={rol:'dueno',name:'Dueño Prueba',claveCambiada:true,permisos:{}};
  for(let i=0;i<6;i++){const id='al'+i;
    DB.usuarios[id]={rol:'alumno',name:'Alumno '+i,sede:'UIO',beca:0,plan:'mensual',matricula:'normal',correo:id+'@x.com',email:id+'@x.com',onboarding:{hecho:true},claveCambiada:true};
    DB.pagos[id]={m:{c1:true},mat:true};}
  return DB;
}
async function abrir(browser,DB){
  const page=await browser.newPage();const errores=[];
  page.on('pageerror',e=>errores.push(e.message));
  await page.addInitScript(`window.__FAKE_DB=${JSON.stringify(DB)};`);
  await page.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',body:FAKE,headers:{'access-control-allow-origin':'*'}}));
  await page.route(/cdnjs|fonts\./,r=>r.fulfill({body:''}));
  await page.goto('file://'+path.join(root,'portal','index.html'));
  await page.waitForFunction(()=>typeof state!=='undefined'&&state.user&&state.alumnos&&state.alumnos.length>0,null,{timeout:15000});
  await page.waitForTimeout(400);
  return {page,errores};
}
const toast=page=>page.evaluate(()=>{const t=document.getElementById('toast');return t?t.textContent:'';});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
const page=await browser.newPage();page.on('pageerror',e=>console.log('ERR',e.message));page.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await page.addInitScript(`window.__FAKE_DB=${JSON.stringify(datos())};`);
await page.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',body:FAKE,headers:{'access-control-allow-origin':'*'}}));
await page.route(/cdnjs|fonts\./,r=>r.fulfill({body:''}));
await page.goto('file://'+path.join(root,'portal','index.html'));await page.waitForTimeout(4000);
console.log(await page.evaluate(()=>JSON.stringify({u:!!state.user,a:state.alumnos&&state.alumnos.length})));await browser.close();})();
