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
async function test(n,f){await f();passed++;console.log('OK '+n);}

(async()=>{
  const browser=await chromium.launch();
  try{
    await test('marcar una cuota escribe solo ese campo',async()=>{
      const {page,errores}=await abrir(browser,datos());
      await page.evaluate(()=>navigate('pagos'));
      await page.evaluate(()=>togglePago('al1','c2'));
      await page.waitForTimeout(300);
      const llamadas=await page.evaluate(()=>__fbStats.calls.filter(c=>c.startsWith('updateDoc pagos/al1')||c.startsWith('setDoc pagos/al1')));
      assert.equal(llamadas.length,1);assert.match(llamadas[0],/^updateDoc pagos\/al1 /);assert.match(llamadas[0],/m\.c2/);
      assert.doesNotMatch(llamadas[0],/m\.c1(,|$)/);
      assert.equal(await page.evaluate(()=>__FAKE_DB.pagos.al1.m.c2),true);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('si el pago falla vuelve a como estaba y no dice guardado',async()=>{
      const {page}=await abrir(browser,datos());
      await page.evaluate(()=>navigate('pagos'));
      await page.evaluate(()=>{window.__FAIL_WRITES=true;return togglePago('al2','c3');});
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>!!state.pagos.al2.m.c3),false);
      assert.match(await toast(page),/no se guardó/i);
      // al volver la conexión, el mismo toque sí guarda
      await page.evaluate(()=>{window.__FAIL_WRITES=false;return togglePago('al2','c3');});
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>__FAKE_DB.pagos.al2.m.c3),true);await page.close();
    });
    await test('doble toque en un pago no manda dos cambios',async()=>{
      const {page}=await abrir(browser,datos());
      await page.evaluate(()=>navigate('pagos'));
      await page.evaluate(()=>{togglePago('al3','c2');togglePago('al3','c2');});
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>__FAKE_DB.pagos.al3.m.c2),true);await page.close();
    });
    await test('la asistencia solo dice guardada cuando se guardó',async()=>{
      const {page}=await abrir(browser,datos());
      await page.evaluate(()=>{navigate('asistencia');state.attSession={key:'sabado_2026-12-05',data:{al0:'P',al1:'F'}};window.__FAIL_WRITES=true;});
      await page.evaluate(()=>saveAttendance());
      assert.match(await toast(page),/no se guardó/i);
      await page.evaluate(()=>{window.__FAIL_WRITES=false;});
      await page.evaluate(()=>saveAttendance());
      assert.match(await toast(page),/Asistencia guardada/);
      assert.equal(await page.evaluate(()=>__FAKE_DB.asistencia['sabado_2026-12-05'].registros.al1),'F');await page.close();
    });
    await test('con la carga incompleta no se da nada por guardado',async()=>{
      const {page}=await abrir(browser,datos());
      const ok=await page.evaluate(()=>{_cargaCompleta=false;return guardarDoc('pagos','al4',{m:{c1:false}});});
      assert.equal(ok,false);assert.match(await toast(page),/no terminó de cargar/);await page.close();
    });
  } finally { await browser.close(); }
  console.log(passed+' pruebas del portal pasaron; no se usó Firebase real.');
})().catch(e=>{console.error(e);process.exit(1);});
