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
  // Al entrar, administración corre migraciones únicas (datos privados,
  // resumen de asistencia, multas): se espera a que terminen.
  await page.waitForTimeout(700);
  await page.waitForFunction(()=>typeof _migrando==='undefined'||!_migrando,null,{timeout:15000});
  await page.waitForTimeout(200);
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
    await test('invitado de Nacional el sábado: cuenta aparte y la tardanza sí multa',async()=>{
      const DB=datos();
      DB.usuarios.nac1={rol:'alumno',name:'Nacional Uno',sede:'NAC',beca:100,plan:'mensual',matricula:'exenta',correo:'n@x.com',email:'n@x.com',onboarding:{hecho:true},claveCambiada:true};
      DB.pagos.nac1={m:{},mat:true};
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>{navigate('asistencia');abrirSesion('sabado','2026-12-05');});
      // no sale en la lista hasta que se agrega como invitado
      assert.equal(await page.evaluate(()=>document.getElementById('attendance-grid').textContent.includes('Nacional Uno Invitado')),false);
      assert.equal(await page.evaluate(()=>!!document.querySelector('#att-invitado option[value="nac1"]')),true);
      await page.evaluate(()=>{document.getElementById('att-invitado').value='nac1';agregarInvitado();});
      assert.match(await page.evaluate(()=>document.getElementById('attendance-grid').textContent),/Invitado · voluntario/);
      // marcar todos presentes no toca al invitado; falta injustificada no se le puede poner
      await page.evaluate(()=>marcarTodosPresentes());
      assert.equal(await page.evaluate(()=>state.attSession.data.nac1),undefined);
      await page.evaluate(()=>{const b=document.createElement('div');b.innerHTML='<div class="att-toggle"><button></button></div>';setAtt('nac1','FI',b.querySelector('button'));});
      assert.equal(await page.evaluate(()=>state.attSession.data.nac1),undefined);
      await page.evaluate(()=>{const b=[...document.querySelectorAll('.att-btn.tardanza')].find(x=>x.getAttribute('onclick').includes('nac1'));setAtt('nac1','T',b);setMin('nac1',20);});
      await page.evaluate(()=>saveAttendance());await page.waitForTimeout(300);
      const st=await page.evaluate(()=>getAlumnoStats('nac1'));
      assert.equal(st.VOL,1);assert.equal(st.T,0);assert.equal(st.faltas,0);assert.equal(st.total,0);
      assert.equal(await page.evaluate(()=>state.multas.filter(m=>m.username==='nac1'&&m.auto).map(m=>m.monto).join()),'8');
      // quitarlo borra la marca y su multa
      await page.evaluate(()=>{quitarInvitado('nac1');return saveAttendance();});await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>state.multas.filter(m=>m.username==='nac1').length),0);
      assert.equal(await page.evaluate(()=>getAlumnoStats('nac1').VOL),0);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('tardanza: $2 cada 10 min si avisó, el doble si no avisó; las viejas quedan en $2',async()=>{
      const DB=datos();
      const {page,errores}=await abrir(browser,DB);
      const u=await page.evaluate(()=>state.alumnos.find(a=>alumnoEnSesion(a,'sabado')).username);
      await page.evaluate(()=>{navigate('asistencia');abrirSesion('sabado','2026-12-05');});
      await page.evaluate(u=>{const b=[...document.querySelectorAll('.att-btn.tardanza')].find(x=>x.getAttribute('onclick').includes("'"+u+"'"));setAtt(u,'T',b);setMin(u,20);},u);
      assert.equal(await page.evaluate(u=>state.attSession.data[u],u),'T:20:n');
      await page.evaluate(()=>saveAttendance());await page.waitForTimeout(300);
      const m1=await page.evaluate(u=>state.multas.find(m=>m.username===u&&m.auto),u);
      assert.equal(m1.monto,8);assert.match(m1.motivo,/sin aviso/);
      await page.evaluate(u=>{setAviso(u,true);return saveAttendance();},u);await page.waitForTimeout(300);
      assert.equal(await page.evaluate(u=>state.multas.find(m=>m.username===u&&m.auto).monto,u),4);
      assert.equal(await page.evaluate(()=>leerTardanza('T:25').aviso),null);
      assert.equal(await page.evaluate(()=>tarifaAtraso(leerTardanza('T:25').aviso)),2);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('migración: datos privados aparte, resumen de asistencia y multas en pagos, sin borrar lo viejo',async()=>{
      const DB=datos();
      DB.usuarios.al1.cedula='1712345678';DB.usuarios.al1.repNombre='Mamá';DB.usuarios.al1.beca=40;
      DB.asistencia['sabado_2026-12-05']={registros:{al1:'T:20',al2:'P'}};
      DB.colecciones.multas.items=[
        {id:'auto_sabado_2026-12-05_al1',username:'al1',fecha:'2026-12-05',motivo:'Atraso',monto:4,pagada:true,auto:true,cobradaPor:'Mate'},
        {id:'man_1',username:'al2',fecha:'2026-12-01',motivo:'Libro',monto:5,pagada:false,auto:false}];
      const {page,errores}=await abrir(browser,DB);
      const db=await page.evaluate(()=>__FAKE_DB);
      assert.equal(db.privados.al1.cedula,'1712345678');assert.equal(db.privados.al1.beca,40);
      assert.equal(db.usuarios.al1.cedula,'1712345678','la copia vieja queda hasta la limpieza');
      assert.equal(db.asistenciaAlumno.al1.r['sabado_2026-12-05'],'T:20');
      assert.equal(db.pagos.al1.multas.pagadas['auto_sabado_2026-12-05_al1'].n,'Mate');
      assert.equal(db.pagos.al2.multas.manuales[0].monto,5);
      assert.equal(db.colecciones.multas.items.length,2,'el documento viejo no se toca');
      assert.ok(db.config.general.multasV2&&db.config.general.resumenAsistenciaV1);
      const mu=await page.evaluate(()=>state.multas.map(m=>m.username+':'+m.monto+':'+m.pagada).sort().join());
      assert.equal(mu,'al1:4:true,al2:5:false');
      // limpieza: los perfiles quedan sin datos privados y la app los sigue viendo
      await page.evaluate(()=>{window.confirm=()=>true;return limpiarPrivadosPerfil();});await page.waitForTimeout(300);
      const db2=await page.evaluate(()=>__FAKE_DB);
      assert.equal(db2.usuarios.al1.cedula,undefined);assert.equal(db2.usuarios.al1.beca,undefined);
      assert.equal(await page.evaluate(()=>state.alumnos.find(a=>a.username==='al1').beca),40);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('profesor: no lee datos privados ni pagos; su tardanza genera multa sin escribir multas',async()=>{
      const DB=datos();DB.usuarios.dueno1={rol:'profesor',name:'Profe',claveCambiada:true};
      DB.privados={al1:{cedula:'1'}};
      const {page,errores}=await abrir(browser,DB);
      const calls=await page.evaluate(()=>__fbStats.calls.join('|'));
      assert.ok(!/privados|getDocs pagos|colecciones\/multas/.test(calls),calls);
      await page.evaluate(()=>{navigate('asistencia');abrirSesion('sabado','2026-12-05');});
      await page.evaluate(()=>{const b=[...document.querySelectorAll('.att-btn.tardanza')].find(x=>x.getAttribute('onclick').includes("'al1'"));setAtt('al1','T',b);});
      await page.evaluate(()=>saveAttendance());await page.waitForTimeout(400);
      const db=await page.evaluate(()=>__FAKE_DB);
      assert.equal(db.asistenciaAlumno.al1.r['sabado_2026-12-05'],'T:10:n');
      assert.equal(db.colecciones.multas.items.length,0);
      assert.match(await toast(page),/guardada/i);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('alumno: lee solo lo suyo y ve su asistencia y multas',async()=>{
      const DB=datos();DB.usuarios.dueno1={rol:'alumno',name:'Ana',sede:'UIO',onboarding:{hecho:true},claveCambiada:true,email:'mate@x.com'};
      DB.privados={dueno1:{beca:50,plan:'mensual',matricula:'normal'}};
      DB.pagos.dueno1={m:{},multas:{pagadas:{},manuales:[{id:'man_9',fecha:'2026-12-01',motivo:'Libro',monto:3}]}};
      DB.asistenciaAlumno={dueno1:{r:{'sabado_2026-12-05':'T:20:a','martes_2026-12-01':'P'}}};
      DB.config.general={cicloNombre:'Prueba',inicioAnio:2026,inicioMes:11,numCuotas:6};
      const page=await browser.newPage();const errores=[];page.on('pageerror',e=>errores.push(e.message));
      await page.addInitScript(`window.__FAKE_DB=${JSON.stringify(DB)};`);
      await page.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',body:FAKE,headers:{'access-control-allow-origin':'*'}}));
      await page.route(/cdnjs|fonts\./,r=>r.fulfill({body:''}));
      await page.goto('file://'+path.join(root,'portal','index.html'));
      await page.waitForFunction(()=>typeof state!=='undefined'&&state.user&&state.alumnos&&state.alumnos.length===1,null,{timeout:15000});
      await page.waitForTimeout(400);
      const calls=await page.evaluate(()=>__fbStats.calls.join('|'));
      assert.ok(!/getDocs asistencia|colecciones\/multas|getDocs usuarios/.test(calls),calls);
      assert.equal(await page.evaluate(()=>state.alumnos[0].beca),50);
      const st=await page.evaluate(()=>getAlumnoStats('dueno1'));assert.equal(st.T,1);assert.equal(st.P,1);
      assert.equal(await page.evaluate(()=>state.multas.map(m=>m.monto).sort().join()),'3,4');
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('retirar archiva sin borrar pagos y se puede reincorporar',async()=>{
      const {page,errores}=await abrir(browser,datos());
      await page.evaluate(()=>{navigate('alumnos');retirarAlumno('al3');return retirarAlumno('al3');});await page.waitForTimeout(300);
      let db=await page.evaluate(()=>__FAKE_DB);
      assert.equal(db.usuarios.al3.retirado,true);assert.equal(db.usuarios.al3.suspendido,true);assert.ok(db.pagos.al3);
      assert.equal(await page.evaluate(()=>state.alumnos.some(a=>a.username==='al3')),false);
      await page.evaluate(()=>reincorporarAlumno('al3'));await page.waitForTimeout(300);
      db=await page.evaluate(()=>__FAKE_DB);
      assert.equal(db.usuarios.al3.retirado,undefined);assert.equal(db.usuarios.al3.suspendido,false);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('lista de espera: la segunda visita solo lee las inscripciones nuevas',async()=>{
      const DB=datos();
      DB.postulaciones={web_a:{nombre:'Ana',whatsapp:'0999999999',quien:'Estudiante',curso:'1.º de bachillerato',modalidad:'Quito presencial',fecha:'2026-12-01T10:00:00.000Z',origen:'web',ciudad:'Quito'},
                        web_b:{nombre:'Beto',whatsapp:'0988888888',quien:'Estudiante',curso:'1.º de bachillerato',modalidad:'En línea',fecha:'2026-12-02T10:00:00.000Z',origen:'web',ciudad:'Loja'}};
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>cargarPostulaciones());await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>postulacionesWeb.length),2);
      await page.evaluate(()=>{__FAKE_DB.postulaciones.web_c={nombre:'Caro',whatsapp:'0977777777',quien:'Estudiante',curso:'1.º de bachillerato',modalidad:'En línea',fecha:'2026-12-07T10:00:00.000Z',origen:'web',ciudad:'Ambato'};__fbStats.reads=0;});
      await page.evaluate(()=>cargarPostulaciones());await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>postulacionesWeb.length),3);
      assert.equal(await page.evaluate(()=>__fbStats.reads),1,'solo la nueva');
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('enlace de la sesión: el profesor lo publica y el alumno ve un botón, no el enlace',async()=>{
      const DB=datos();DB.usuarios.dueno1={rol:'profesor',name:'Profe',claveCambiada:true};
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>navigate('asistencia'));
      await page.evaluate(()=>{document.getElementById('enlace-url').value='https://zoom.us/j/123456789?pwd=abc';document.getElementById('enlace-fecha').value=fechaISO(new Date());return publicarEnlaceClase();});
      await page.waitForTimeout(200);
      const db=await page.evaluate(()=>__FAKE_DB.colecciones.enlaceClase);
      assert.equal(db.url,'https://zoom.us/j/123456789?pwd=abc');
      await page.evaluate(()=>{document.getElementById('enlace-url').value='https://malicioso.com/x';return publicarEnlaceClase();});
      assert.match(await toast(page),/Zoom, Google Meet o Teams/);
      await page.close();
      const DB2=datos();DB2.usuarios.dueno1={rol:'alumno',name:'Ana',sede:'UIO',onboarding:{hecho:true},claveCambiada:true,email:'mate@x.com'};
      DB2.colecciones.enlaceClase=db;
      const p2=await browser.newPage();const err2=[];p2.on('pageerror',e=>err2.push(e.message));
      await p2.addInitScript(`window.__FAKE_DB=${JSON.stringify(DB2)};`);
      await p2.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',body:FAKE,headers:{'access-control-allow-origin':'*'}}));
      await p2.route(/cdnjs|fonts\./,r=>r.fulfill({body:''}));
      await p2.goto('file://'+path.join(root,'portal','index.html'));
      await p2.waitForFunction(()=>typeof state!=='undefined'&&state.user&&state.enlaceClase,null,{timeout:15000});
      await p2.evaluate(()=>renderAlumnoHome());
      const html=await p2.evaluate(()=>document.getElementById('al-enlace-clase').innerHTML);
      assert.match(html,/Entrar a la sesión/);assert.ok(!html.includes('zoom.us'),'el enlace no aparece en la página');
      assert.deepEqual(errores,[]);assert.deepEqual(err2,[]);await p2.close();
    });
    await test('profe: cambio de contraseña obligatorio explica el error y no se queda trabado',async()=>{
      const DB=datos();DB.usuarios.dueno1={rol:'profesor',name:'Mateo Profe',claveCambiada:true};
      const {page,errores}=await abrir(browser,DB);
      const intentar=async(fallo)=>page.evaluate(async f=>{
        _passIngreso='temporal1';state.user.claveCambiada=false;abrirCambioObligatorio(state.user);
        bvEl('bv-pass1').value='nueva-Clave-123';bvEl('bv-pass2').value='nueva-Clave-123';
        window.__FAIL_AUTH=f;window.__passCambiada=false;await bvGuardarPass();window.__FAIL_AUTH='';
        return {err:bvEl('bv-err1').textContent,abierta:document.getElementById('bienvenida').classList.contains('open')};},fallo);
      let r=await intentar('auth/network-request-failed');
      assert.match(r.err,/internet/);assert.ok(r.abierta);
      r=await intentar('auth/invalid-credential');
      assert.match(r.err,/Cerrar sesión/);
      r=await intentar('auth/algo-raro');
      assert.match(r.err,/auth\/algo-raro/);
      assert.ok(await page.evaluate(()=>!!document.querySelector('#bv-p1 a[onclick*="bvCerrarSesion"]')));
      // Todo bien: guarda la marca y entra
      r=await intentar('');
      assert.equal(r.abierta,false);
      assert.equal(await page.evaluate(()=>__FAKE_DB.usuarios.dueno1.claveCambiada),true);
      // La contraseña cambia pero la marca del perfil falla: entra igual, sin error genérico
      await page.evaluate(()=>{__FAKE_DB.usuarios.dueno1.claveCambiada=false;window.__FAIL_WRITES=true;});
      r=await intentar('');
      await page.evaluate(()=>{window.__FAIL_WRITES=false;});
      assert.equal(r.abierta,false);assert.match(await toast(page),/Contraseña actualizada/);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('admin ve el botón de la sesión de hoy en su dashboard, sin el enlace a la vista',async()=>{
      const DB=datos();DB.usuarios.dueno1={rol:'admin',name:'Admin',claveCambiada:true};
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>{state.enlaceClase={url:'https://zoom.us/j/999',fecha:fechaISO(new Date()),por:'Profe'};navigate('dashboard');});
      const html=await page.evaluate(()=>document.getElementById('dash-enlace-clase').innerHTML);
      assert.match(html,/Entrar a la sesión/);assert.ok(!html.includes('zoom.us'));
      assert.ok(await page.evaluate(()=>document.getElementById('dash-enlace-clase').style.display!=='none'));
      await page.evaluate(()=>{navigate('asistencia');});
      assert.match(await page.evaluate(()=>document.getElementById('enlace-actual').innerHTML),/abrirEnlaceEquipo/);
      await page.evaluate(()=>{state.enlaceClase=null;navigate('dashboard');});
      assert.equal(await page.evaluate(()=>document.getElementById('dash-enlace-clase').style.display),'none');
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('pagaré: activar, abonar, condonar y anular; el alumno lo ve en su cuenta',async()=>{
      const DB=datos();DB.usuarios.al1.beca=50;
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>{window.confirm=()=>true;window.prompt=()=>'5';navigate('pagares');});
      const opciones=await page.evaluate(()=>[...document.querySelectorAll('#pagare-alumno option')].map(o=>o.value));
      assert.ok(opciones.includes('al1'));assert.ok(!opciones.includes('al2'));
      const esperado=await page.evaluate(()=>{const a=state.alumnos.find(x=>x.username==='al1');return deCent(valorPagareCent(a));});
      assert.ok(esperado>0);
      await page.evaluate(()=>{document.getElementById('pagare-alumno').value='al1';verPagare();
        document.getElementById('pg-causal').value='faltas';document.getElementById('pg-nota').value='Aviso enviado';});
      await page.evaluate(()=>activarPagare());await page.waitForTimeout(150);
      let pg=await page.evaluate(()=>__FAKE_DB.pagos.al1.pagare);
      assert.equal(pg.activo,true);assert.equal(pg.monto,esperado);assert.equal(pg.causal,'faltas');
      assert.ok(await page.evaluate(()=>__FAKE_DB.pagos.al1.m.c1===true),'no toca las cuotas');
      assert.match(await page.evaluate(()=>document.getElementById('pagos-table').innerHTML),/Pagaré activado/);
      await page.evaluate(()=>{document.getElementById('pg-abono').value='10';});
      await page.evaluate(()=>abonarPagare());await page.waitForTimeout(150);
      await page.evaluate(()=>condonarPagare());await page.waitForTimeout(150);
      const e=await page.evaluate(()=>estadoPagare(state.alumnos.find(x=>x.username==='al1')));
      assert.equal(e.abonado,10);assert.equal(e.condonado,5);assert.equal(e.saldo,Math.round((esperado-15)*100)/100);
      // No deja abonar más del saldo
      await page.evaluate(s=>{document.getElementById('pg-abono').value=String(s+1);},e.saldo);
      await page.evaluate(()=>abonarPagare());
      assert.match(await toast(page),/hasta el saldo/);
      assert.match(await page.evaluate(()=>document.getElementById('pagares-resumen').textContent),/Activados1/);
      await page.evaluate(()=>anularPagare());await page.waitForTimeout(150);
      pg=await page.evaluate(()=>__FAKE_DB.pagos.al1.pagare);
      assert.equal(pg.anulado,true);assert.equal(pg.activo,false);
      assert.equal(await page.evaluate(()=>estadoPagare(state.alumnos.find(x=>x.username==='al1'))),null);
      assert.deepEqual(errores,[]);await page.close();
      // Vista del alumno
      const DB2=datos();DB2.usuarios.dueno1={rol:'alumno',name:'Ana',sede:'UIO',beca:100,onboarding:{hecho:true},claveCambiada:true,email:'mate@x.com'};
      DB2.pagos.dueno1={m:{},mat:true,pagare:{activo:true,causal:'abandono',fecha:'2026-12-01',monto:300,condonado:0,abonos:[{v:50,f:'2026-12-05'}],nota:'Se notificó por correo'}};
      const r2=await abrir(browser,DB2);
      const h=await r2.page.evaluate(()=>document.getElementById('al-pagos').innerHTML);
      assert.match(h,/Pagaré activado/);assert.match(h,/250\.00/);assert.ok(!/no tienes valores por pagar/.test(h));
      assert.match(await r2.page.evaluate(()=>document.body.innerText),/Tienes un pagaré activado/);
      assert.deepEqual(r2.errores,[]);await r2.page.close();
    });
    await test('pagaré activado: solo las cuotas restantes usan la beca nueva y entra en la facturación',async()=>{
      const DB=datos();DB.usuarios.al1.beca=0;
      const {page,errores}=await abrir(browser,DB);
      const r=await page.evaluate(()=>{
        const a=state.alumnos.find(x=>x.username==='al1');const M=getMeses(a.sede);
        const corte=fechaISO(new Date(vencimientoCuota(a.sede,M[2]).getTime()-86400000));
        getPagos(a).pagare={activo:true,causal:'faltas',fecha:corte,monto:100,condonado:0,abonos:[{v:40,f:corte}],beca:50};
        const base=getConfig().cuotaBase;
        navigate('pagos');
        return {base,c0:cuotaMesDe(a,M[0].k),c1:cuotaMesDe(a,M[1].k),c2:cuotaMesDe(a,M[2].k),cU:cuotaMesDe(a,M[M.length-1].k),
          valor:deCent(valorPagareCent(a)),n:getConfig().numCuotas,
          tabla:document.getElementById('pagos-mes').textContent};
      });
      assert.equal(r.c0,r.base/2);assert.equal(r.c1,r.base/2);
      assert.equal(r.c2,r.base);assert.equal(r.cU,r.base);
      assert.equal(r.valor,r.base/2*r.n,'el valor firmado no cambia al quitar la beca');
      assert.match(r.tabla,/Pagarés activados/);
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('menú por áreas: secciones, pestañas e inscripciones pendientes',async()=>{
      const DB=datos();DB.usuarios.al2.onboarding={hecho:false};DB.pagos.al3.mat=false;
      const {page,errores}=await abrir(browser,DB);
      const secciones=await page.evaluate(()=>[...document.querySelectorAll('#sidebar-nav .nav-section')].map(x=>x.textContent));
      assert.deepEqual(secciones,['Inicio','Programa','Finanzas','Admisiones','Comunidad','Administración']);
      assert.ok(await page.evaluate(()=>!!document.getElementById('nav-respaldo')&&document.getElementById('btn-backup').style.display==='none'));
      // Finanzas: pestañas y páginas separadas
      await page.evaluate(()=>navigate('pagares'));
      const tabs=await page.evaluate(()=>[...document.querySelectorAll('#page-pagares .area-tabs button')].map(b=>b.textContent));
      assert.deepEqual(tabs,['Cobranza','Pagarés','Becas y referidos','Multas y fondo']);
      assert.equal(await page.evaluate(()=>document.querySelector('#page-pagares .area-eyebrow').textContent),'Finanzas');
      assert.ok(await page.evaluate(()=>document.getElementById('page-pagares').contains(document.getElementById('pagares-card'))));
      assert.ok(await page.evaluate(()=>document.getElementById('page-becas').contains(document.getElementById('referidos-editor-card'))));
      await page.evaluate(()=>document.querySelector('#page-pagares .area-tabs button').click());
      assert.ok(await page.evaluate(()=>document.getElementById('page-pagos').classList.contains('active')));
      // Cobranza: filtro de chips
      await page.evaluate(()=>{_filtroCobro='todos';renderPagos();});
      assert.match(await page.evaluate(()=>document.getElementById('pagos-chips').textContent),/Todos 6/);
      // Inscripciones pendientes
      await page.evaluate(()=>navigate('inscripciones'));
      const tabla=await page.evaluate(()=>document.getElementById('insc-tabla').textContent);
      assert.match(tabla,/Alumno 2/);assert.match(tabla,/Alumno 3/);
      const soloCuenta=await page.evaluate(()=>{_filtroInsc='cuenta';renderInscripciones();return document.getElementById('insc-tabla').textContent;});
      assert.match(soloCuenta,/Alumno 2/);assert.ok(!/Alumno 3/.test(soloCuenta));
      const soloMat=await page.evaluate(()=>{_filtroInsc='matricula';renderInscripciones();return document.getElementById('insc-tabla').textContent;});
      assert.match(soloMat,/Alumno 3/);assert.ok(!/Alumno 2/.test(soloMat));
      assert.match(await page.evaluate(()=>document.getElementById('insc-stats').textContent),/Cuenta activada5 \/ 6/);
      assert.deepEqual(errores,[]);await page.close();
      // Profesor: sin Finanzas ni Administración
      const DB2=datos();DB2.usuarios.dueno1={rol:'profesor',name:'Profe',claveCambiada:true,permisos:{}};
      const r2=await abrir(browser,DB2);
      const s2=await r2.page.evaluate(()=>[...document.querySelectorAll('#sidebar-nav .nav-section')].map(x=>x.textContent));
      assert.deepEqual(s2,['Inicio','Programa']);
      assert.deepEqual(r2.errores,[]);await r2.page.close();
    });
    await test('inicio: «Para hoy» lista lo pendiente con su botón y no lee nada',async()=>{
      const DB=datos();DB.pagos.al3.mat=false;DB.usuarios.al2.onboarding={hecho:false};
      const {page,errores}=await abrir(browser,DB);
      const lecturas=await page.evaluate(()=>{window.__lecturas=0;const g=window.fb.getDoc,gs=window.fb.getDocs;
        window.fb.getDoc=function(){window.__lecturas++;return g.apply(this,arguments);};
        window.fb.getDocs=function(){window.__lecturas++;return gs.apply(this,arguments);};
        navigate('dashboard');return window.__lecturas;});
      assert.equal(lecturas,0,'el inicio no hace lecturas');
      const txt=await page.evaluate(()=>document.getElementById('dash-hoy').textContent);
      assert.match(txt,/inscripciones? incompletas?/);
      assert.ok(await page.evaluate(()=>document.querySelectorAll('#dash-hoy .hoy-item button').length>0));
      assert.ok(await page.evaluate(()=>document.querySelectorAll('#dash-metrics .al-metric').length===4));
      assert.ok(await page.evaluate(()=>!document.getElementById('chart-cobranza')));
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('portal del alumno: avisos, calendario, comprobante, encuesta y proyecto',async()=>{
      // Alumno con sesión hoy (sábado presencial o martes virtual según el día)
      const DB=datos();DB.usuarios.dueno1={rol:'alumno',name:'Ana',sede:'UIO',beca:0,plan:'mensual',matricula:'normal',onboarding:{hecho:true},claveCambiada:true,email:'mate@x.com'};
      DB.pagos.dueno1={m:{},mat:false};
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>{window.confirm=()=>true;});
      // Bloques nuevos
      const tit=await page.evaluate(()=>[...document.querySelectorAll('#al-blocks h4')].map(h=>h.textContent).join('|'));
      assert.match(tit,/Avisar atraso o falta/);assert.match(tit,/Mi calendario/);assert.match(tit,/Mi proyecto/);
      // Aviso de falta para la próxima sesión
      const hayProx=await page.evaluate(()=>!!document.getElementById('av-ses'));
      if(hayProx){
        await page.evaluate(()=>{document.getElementById('av-motivo').value='Cita médica con el doctor';});
        await page.evaluate(()=>avisarFalta());await page.waitForTimeout(100);
        const ap=await page.evaluate(()=>__FAKE_DB.alumnoPortal.dueno1);
        assert.equal(ap.avisos.length,1);assert.equal(ap.avisos[0].tipo,'falta');assert.ok(!('revAvisos' in ap));
        assert.match(await page.evaluate(()=>document.getElementById('al-avisos').textContent),/En revisión/);
        // Calendario con botón .ics
        assert.match(await page.evaluate(()=>document.getElementById('al-calendario').textContent),/Agregar a mi calendario/);
      }
      // Comprobante: link inválido rechazado, válido guardado
      await page.evaluate(()=>{document.querySelector('#al-comprobante details').open=true;document.getElementById('cp-url').value='hola';});
      await page.evaluate(()=>enviarComprobante());
      assert.match(await toast(page),/link completo/);
      await page.evaluate(()=>{document.getElementById('cp-concepto').value='mat';document.getElementById('cp-url').value='https://drive.google.com/file/d/abc123/view';});
      await page.evaluate(()=>enviarComprobante());await page.waitForTimeout(100);
      const cps=await page.evaluate(()=>__FAKE_DB.alumnoPortal.dueno1.comprobantes);
      assert.equal(cps.length,1);assert.equal(cps[0].clave,'mat');
      // Proyecto
      await page.evaluate(()=>pintarProyectoAlumno(true));await page.waitForTimeout(100);
      await page.evaluate(()=>{document.getElementById('pr-nombre').value='UCulture';document.getElementById('pr-etapa').value='2';document.getElementById('pr-avance').value='Validamos con 20 estudiantes';});
      await page.evaluate(()=>guardarProyecto());await page.waitForTimeout(100);
      const pr=await page.evaluate(()=>__FAKE_DB.proyectos.dueno1);
      assert.equal(pr.nombre,'UCulture');assert.equal(pr.etapa,2);assert.equal(pr.avances.length,1);
      // Encuesta: sesión de ayer con presente
      const k=await page.evaluate(()=>{const d=new Date(Date.now()-864e5);const k='sabado_'+fechaISO(d);state.asistencia[k]={dueno1:'P'};return k;});
      assert.equal(await page.evaluate(()=>encuestaPendiente()),k);
      await page.evaluate(k=>{abrirEncuesta(k);document.querySelectorAll('.enc-estrellas').forEach((g,i)=>marcarEstrella(g.children[3+(i%2)],4+(i%2)));},k);
      await page.evaluate(()=>enviarEncuesta());await page.waitForTimeout(150);
      const op=await page.evaluate(()=>__FAKE_DB.opiniones.dueno1);
      assert.equal(op.items[0].id,k);assert.equal(op.items[0].s1,4);
      assert.equal(await page.evaluate(()=>encuestaPendiente()),null);
      assert.deepEqual(errores,[]);await page.close();
      // Equipo: ve el comprobante, lo aprueba y la matrícula queda pagada; ve el aviso
      const DB2=datos();
      const hoy=new Date();const f=new Date(hoy.getTime()+2*864e5).toISOString().slice(0,10);
      DB2.pagos.al1.mat=false;
      DB2.alumnoPortal={al1:{t:new Date().toISOString(),comprobantes:[{id:'cmpr0001',clave:'mat',concepto:'Matrícula',monto:15,url:'https://drive.google.com/x/abc',t:new Date().toISOString()}],
        avisos:[{id:'avis0001',tipo:'falta',fecha:f,sesion:'sabado',motivo:'Viaje familiar',t:new Date().toISOString()}]}};
      const r2=await abrir(browser,DB2);
      await r2.page.waitForFunction(()=>state.portalAlumnos&&state.portalAlumnos.al1,null,{timeout:5000});
      await r2.page.evaluate(()=>navigate('pagos'));
      assert.match(await r2.page.evaluate(()=>document.getElementById('comprobantes-lista').textContent),/Alumno 1/);
      await r2.page.evaluate(()=>revisarComprobante('al1','cmpr0001','aprobado'));await r2.page.waitForTimeout(250);
      assert.equal(await r2.page.evaluate(()=>__FAKE_DB.alumnoPortal.al1.revComprobantes.cmpr0001.estado),'aprobado');
      assert.equal(await r2.page.evaluate(()=>__FAKE_DB.pagos.al1.mat),true);
      await r2.page.evaluate(()=>navigate('asistencia'));
      assert.match(await r2.page.evaluate(()=>document.getElementById('avisos-lista').textContent),/Viaje familiar/);
      await r2.page.evaluate(()=>revisarAviso('al1','avis0001','justificada'));await r2.page.waitForTimeout(150);
      assert.equal(await r2.page.evaluate(()=>__FAKE_DB.alumnoPortal.al1.revAvisos.avis0001.estado),'justificada');
      const ses=await r2.page.evaluate(f=>{const s={key:'sabado_'+f,tipo:'sabado',fecha:f,data:{}};aplicarAvisos(s);return s.data.al1;},f);
      assert.equal(ses,'FJ');
      assert.deepEqual(r2.errores,[]);await r2.page.close();
    });
    await test('seguridad: lo que escribe un alumno no puede inyectar nada en la pantalla del equipo',async()=>{
      const DB=datos();const f=new Date(Date.now()+864e5).toISOString().slice(0,10);
      DB.alumnoPortal={al1:{t:new Date().toISOString(),
        avisos:[{id:"x');window.__pwn=1;//",tipo:'falta',fecha:f,sesion:'sabado',motivo:'a'},
                {id:'bueno123',tipo:'tarde',fecha:f,sesion:'sabado',min:'<img src=x onerror="window.__pwn=2">',motivo:'"><script>window.__pwn=3</script>'},
                {id:'malafecha1',tipo:'falta',fecha:'2026-12-1"><b>',sesion:'sabado',motivo:'x'}],
        comprobantes:[{id:'cmp00001',clave:"mat',x",concepto:'X',monto:1,url:'javascript:alert(1)'},
                      {id:'cmp00002',clave:'mat',concepto:'<b>Matrícula</b>',monto:'15',url:'https://ok.com/"onmouseover="x'}],
        revAvisos:{bueno123:{estado:'justificada'}}}};
      const {page,errores}=await abrir(browser,DB);
      await page.waitForFunction(()=>state.portalAlumnos&&state.portalAlumnos.al1,null,{timeout:5000});
      const d=await page.evaluate(()=>state.portalAlumnos.al1);
      assert.deepEqual(d.avisos.map(a=>a.id),['bueno123']);assert.equal(d.avisos[0].min,10);
      assert.deepEqual(d.comprobantes.map(c=>c.id),['cmp00002']);assert.equal(d.comprobantes[0].url,'');
      await page.evaluate(()=>{navigate('asistencia');navigate('pagos');navigate('dashboard');});
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>window.__pwn),undefined);
      assert.equal(await page.evaluate(()=>document.querySelectorAll('#comprobantes-lista a').length),0,'sin link inválido');
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('suspensión con motivo: se guarda, el alumno lo ve al entrar y se borra al reactivar',async()=>{
      const DB=datos();
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>{toggleSuspension('al1');});
      assert.ok(await page.evaluate(()=>document.getElementById('modal-suspension').classList.contains('open')));
      await page.evaluate(()=>{document.querySelectorAll('input[name="susp-m"]')[0].checked=true;document.getElementById('susp-texto').value='Cuotas de diciembre y enero.';confirmarSuspension();});
      await page.waitForTimeout(300);
      const u=await page.evaluate(()=>__FAKE_DB.usuarios.al1);
      assert.equal(u.suspendido,true);assert.match(u.suspensionMotivo,/valores pendientes de pago\. Cuotas de diciembre/);
      // «Otro» sin texto no deja suspender
      await page.evaluate(()=>{toggleSuspension('al2');document.querySelector('input[name="susp-m"][value="otro"]').checked=true;confirmarSuspension();});
      assert.match(await toast(page),/Escribe el motivo/);
      await page.evaluate(()=>closeModal('modal-suspension'));
      await page.evaluate(()=>toggleSuspension('al1'));await page.waitForTimeout(300);
      const u2=await page.evaluate(()=>__FAKE_DB.usuarios.al1);
      assert.equal(u2.suspendido,false);assert.ok(!('suspensionMotivo' in u2));
      assert.deepEqual(errores,[]);await page.close();
      // Lo que ve el alumno suspendido al entrar
      const DB2=datos();DB2.usuarios.dueno1={rol:'alumno',name:'Ana',suspendido:true,suspensionMotivo:'Tienes valores pendientes de pago. <b>x</b>',claveCambiada:true,onboarding:{hecho:true}};
      const p2=await browser.newPage();
      await p2.addInitScript(`window.__FAKE_DB=${JSON.stringify(DB2)};`);
      await p2.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',body:FAKE,headers:{'access-control-allow-origin':'*'}}));
      await p2.route(/cdnjs|fonts\./,r=>r.fulfill({body:''}));
      await p2.goto('file://'+path.join(root,'portal','index.html'));
      await p2.waitForFunction(()=>/suspendido/.test((document.getElementById('login-err')||{}).textContent||''),null,{timeout:15000});
      const msg=await p2.evaluate(()=>document.getElementById('login-err').textContent);
      assert.match(msg,/Motivo: Tienes valores pendientes de pago/);assert.ok(!/Comunícate/.test(msg));
      assert.equal(await p2.evaluate(()=>document.querySelectorAll('#login-err b').length),0,'se muestra como texto');
      await p2.close();
    });
    await test('suspendido por el acuerdo: solo ve la pantalla para descargarlo',async()=>{
      const DB2=datos();DB2.usuarios.dueno1={rol:'alumno',name:'Ana Pérez',sede:'UIO',beca:0,plan:'mensual',matricula:'normal',suspendido:true,suspensionModo:'acuerdo',
        suspensionMotivo:'Falta entregar tu acuerdo firmado.',claveCambiada:true,onboarding:{hecho:true},email:'mate@x.com'};
      DB2.privados={dueno1:{cedula:'1712345678',repNombre:'María Pérez'}};
      const p2=await browser.newPage();const errs=[];p2.on('pageerror',e=>errs.push(e.message));
      await p2.addInitScript(`window.__FAKE_DB=${JSON.stringify(DB2)};`);
      await p2.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',body:FAKE,headers:{'access-control-allow-origin':'*'}}));
      await p2.route(/cdnjs|fonts\./,r=>r.fulfill({body:''}));
      await p2.goto('file://'+path.join(root,'portal','index.html'));
      await p2.waitForFunction(()=>document.getElementById('modo-acuerdo').style.display==='flex',null,{timeout:15000});
      assert.equal(await p2.evaluate(()=>document.getElementById('app').style.display),'none');
      assert.equal(await p2.evaluate(()=>document.getElementById('login-screen').style.display),'none');
      assert.match(await p2.evaluate(()=>document.getElementById('modo-acuerdo').textContent),/Ana, falta tu acuerdo firmado/);
      assert.equal(await p2.evaluate(()=>state.alumnos[0].cedula),'1712345678');
      await p2.evaluate(()=>{window.open=()=>({document:{open(){},write(){},close(){}},focus(){},print(){}});generarAcuerdo(state.user.username);});
      await p2.evaluate(()=>doLogout());await p2.waitForTimeout(200);
      assert.equal(await p2.evaluate(()=>document.getElementById('modo-acuerdo').style.display),'none');
      assert.deepEqual(errs,[]);await p2.close();
      // Al suspender con el motivo del acuerdo se guarda el modo; con otro motivo no
      const {page,errores}=await abrir(browser,datos());
      await page.evaluate(()=>{toggleSuspension('al1');document.querySelectorAll('input[name="susp-m"]')[1].checked=true;confirmarSuspension();});
      await page.waitForTimeout(250);
      assert.equal(await page.evaluate(()=>__FAKE_DB.usuarios.al1.suspensionModo),'acuerdo');
      await page.evaluate(()=>toggleSuspension('al1'));await page.waitForTimeout(250);
      assert.ok(await page.evaluate(()=>!('suspensionModo' in __FAKE_DB.usuarios.al1)));
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('alumni: enlace del censo, filtros, búsqueda y sin inyección',async()=>{
      const DB=datos();
      DB.alumni={
        web_00000000000000000000000000000001:{nombre:'Daya Sánchez',whatsapp:'+593991112222',generacion:'5.ª generación',ciudad:'Quito',ocupacion:'Estudio en la universidad',universidad:'PUCE',carrera:'Derecho',intereses:['Mentor','Equipo Unión'],publicar:true,testimonio:'Me cambió la vida',fecha:'2026-12-11T10:00:00Z',consentimiento:true,codigo:'x'},
        web_00000000000000000000000000000002:{nombre:'<img src=x onerror="window.__pwn=1">',whatsapp:'javascript:alert(1)',generacion:'4.ª generación',ciudad:'Ambato',ocupacion:'Trabajo',trabajo:'Diseñador',intereses:['Hackear','Jurado'],fecha:'2026-12-10T10:00:00Z',consentimiento:true,codigo:'x'}};
      const {page,errores}=await abrir(browser,DB);
      await page.evaluate(()=>{window.confirm=()=>true;navigate('alumni');});
      await page.waitForFunction(()=>_alumni!==null,null,{timeout:5000});
      assert.match(await page.evaluate(()=>document.getElementById('alumni-stats').textContent),/Respuestas2/);
      assert.match(await page.evaluate(()=>document.getElementById('censo-enlace').textContent),/cerrado/);
      await page.evaluate(()=>cambiarCenso(true));await page.waitForTimeout(150);
      const cfg=await page.evaluate(()=>__FAKE_DB.config.alumni);
      assert.equal(cfg.activo,true);assert.match(cfg.codigo,/^[A-Za-z0-9]{12}$/);
      assert.match(await page.evaluate(()=>document.getElementById('censo-enlace').textContent),/alumni\/\?c=/);
      await page.evaluate(()=>{_filtroAlumni='Mentor';pintarAlumni();});
      let t=await page.evaluate(()=>document.getElementById('alumni-lista').textContent);
      assert.match(t,/Daya/);assert.ok(!/Ambato/.test(t));
      await page.evaluate(()=>{_filtroAlumni='todos';document.getElementById('alumni-buscar').value='disenador';pintarAlumni();});
      t=await page.evaluate(()=>document.getElementById('alumni-lista').textContent);
      assert.match(t,/Ambato/);assert.ok(!/Daya/.test(t));
      assert.equal(await page.evaluate(()=>window.__pwn),undefined);
      assert.equal(await page.evaluate(()=>document.querySelectorAll('#alumni-lista img').length),0);
      assert.ok(await page.evaluate(()=>!document.getElementById('alumni-lista').innerHTML.includes('javascript:')));
      assert.deepEqual(await page.evaluate(()=>_alumni.find(a=>a.ciudad==='Ambato').intereses),['Jurado']);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#sidebar-nav .nav-section')].some(x=>x.textContent==='Comunidad')));
      assert.deepEqual(errores,[]);await page.close();
    });
    await test('con la carga incompleta no se da nada por guardado',async()=>{
      const {page}=await abrir(browser,datos());
      const ok=await page.evaluate(()=>{_cargaCompleta=false;return guardarDoc('pagos','al4',{m:{c1:false}});});
      assert.equal(ok,false);assert.match(await toast(page),/no terminó de cargar/);await page.close();
    });
  } finally { await browser.close(); }
  console.log(passed+' pruebas del portal pasaron; no se usó Firebase real.');
})().catch(e=>{console.error(e);process.exit(1);});
