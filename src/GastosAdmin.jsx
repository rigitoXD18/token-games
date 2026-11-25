import { useEffect, useState } from 'react';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import { Download, Pencil, Trash2, Plus, RefreshCw } from 'lucide-react';
import './GastosAdmin.css';
import API from "./apiConfig.js";
import { confirmar } from "./tienda/avisos.js";

const CATEGORIAS = ['Publicidad','Empaques','Envíos','Comisiones','Servicios','Transporte','Otros'];
const dinero = (v) => v == null ? 'Pendiente' : Number(v).toLocaleString('es-EC', {style:'currency',currency:'USD'});
const fechaHoy = () => {
  const p = new Intl.DateTimeFormat('en-US', {timeZone:'America/Guayaquil', year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const x = t => p.find(a => a.type === t)?.value;
  return `${x('year')}-${x('month')}-${x('day')}`;
};
const vacio = () => ({fecha:fechaHoy(),categoria:'Publicidad',descripcion:'',monto:'',observaciones:''});
const textoSeguro = v => /^[\s]*[=+\-@\t\r]/.test(String(v ?? '')) ? "'"+String(v) : String(v ?? '');

export default function GastosAdmin() {
  const hoy = fechaHoy();
  const [desde,setDesde] = useState(`${hoy.slice(0,7)}-01`);
  const [hasta,setHasta] = useState(hoy);
  const [form,setForm] = useState(vacio);
  const [editando,setEditando] = useState(null);
  const [gastos,setGastos] = useState([]);
  const [resumen,setResumen] = useState(null);
  const [error,setError] = useState('');
  const [aviso,setAviso] = useState('');
  const [cargando,setCargando] = useState(false);
  const [guardando,setGuardando] = useState(false);
  const [exportando,setExportando] = useState(false);

  async function solicitar(ruta, opciones={}) {
    const r = await fetch(`${API}/api/admin${ruta}`, {credentials:'include', ...opciones,
      headers: opciones.body ? {'Content-Type':'application/json', ...(opciones.headers||{})} : opciones.headers});
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(datos.mensaje || (r.status===401 ? 'Inicia sesión nuevamente' : 'Error del servidor'));
    return datos;
  }

  async function cargar() {
    if (!desde || !hasta || desde > hasta) {setError('Revisa las fechas.');return;}
    setCargando(true); setError(''); setAviso('');
    try {
      const q = `desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`;
      const [lista, total] = await Promise.all([
        solicitar(`/gastos?${q}`),
        solicitar(`/reportes/utilidad-operativa?${q}`)
      ]);
      setGastos(lista); setResumen(total);
    } catch(e) {setError(e.message);} finally {setCargando(false);}
  }

  useEffect(() => { cargar(); }, []); // Consulta inicial con fechas del mes actual.

  function editar(g) {
    setForm({fecha:g.fecha,categoria:g.categoria,descripcion:g.descripcion,
      monto:String(g.monto),observaciones:g.observaciones||''});
    setEditando(g.id);setError('');setAviso('');
    document.getElementById('token-gasto-form')?.scrollIntoView({behavior:'smooth'});
  }
  function limpiar() {setForm(vacio());setEditando(null);}

  async function guardar(e) {
    e.preventDefault();
    if (guardando) return;
    const monto = Number(form.monto);
    if (!form.fecha || !form.descripcion.trim() || !CATEGORIAS.includes(form.categoria) ||
      !Number.isFinite(monto) || monto <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(form.monto))) {
      setError('Revisa fecha, categoría, descripción y monto (máximo dos decimales).');return;
    }
    setGuardando(true);setError('');setAviso('');
    try {
      await solicitar(editando ? `/gastos/${editando}` : '/gastos', {
        method:editando ? 'PUT' : 'POST',
        body:JSON.stringify({...form,monto})
      });
      limpiar(); setAviso('Gasto guardado correctamente.');
      await cargar();
      setAviso('Gasto guardado correctamente.');
    } catch(err) {setError(err.message);} finally {setGuardando(false);}
  }

  async function eliminar(g) {
    const seguro = await confirmar({ titulo: `¿Eliminar el gasto «${g.descripcion}»?`, texto: `Monto: ${dinero(g.monto)}. Se quitará de los reportes de gastos.`, aceptar: "Eliminar", peligro: true });
    if (!seguro) return;
    try {await solicitar(`/gastos/${g.id}`,{method:'DELETE'});await cargar();setAviso('Gasto eliminado.');}
    catch(e) {setError(e.message);}
  }

  async function exportarExcel() {
    if (!resumen || exportando || cargando) return;
    setExportando(true);setError('');
    try {
      const libro = new ExcelJS.Workbook(); libro.creator='TOKEN GAMES';
      const hoja = libro.addWorksheet('Utilidad y gastos');
      hoja.columns=[{width:17},{width:21},{width:40},{width:18},{width:32},{width:22}];
      hoja.views=[{state:'frozen',ySplit:17,showGridLines:false}];
      hoja.pageSetup.orientation='landscape'; hoja.pageSetup.fitToPage=true;hoja.pageSetup.fitToWidth=1;
      const fill = color => ({type:'pattern',pattern:'solid',fgColor:{argb:color}});
      function pintar(row,col,valor,background='FF111426',foreground='FFFFFFFF',bold=false){
        const c=hoja.getRow(row).getCell(col);c.value=valor;c.fill=fill(background);
        c.font={name:'Aptos',size:11,bold,color:{argb:foreground}};
        c.alignment={vertical:'middle',wrapText:true};return c;
      }
      for(let r=1;r<=5;r++){hoja.getRow(r).height=25;for(let c=1;c<=6;c++)pintar(r,c,null,'FF090A14');}
      hoja.mergeCells('C2:F3');let t=hoja.getCell('C2');t.value='TOKEN GAMES';t.font={name:'Aptos Display',bold:true,size:23,color:{argb:'FFFFFFFF'}};t.alignment={horizontal:'center',vertical:'middle'};
      hoja.mergeCells('C4:F4'); t=hoja.getCell('C4');t.value='GASTOS Y UTILIDAD OPERATIVA';t.font={bold:true,size:13,color:{argb:'FF95EEFC'}};t.alignment={horizontal:'center'};
      try {
        const r = await fetch('/logo.png'); if (r.ok) { const b=await r.blob(); const data=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=reject;f.readAsDataURL(b);});
          const image=libro.addImage({base64:data,extension:'png'});hoja.addImage(image,{tl:{col:0.2,row:0.4},ext:{width:110,height:110}}); }
      } catch(e) {console.warn('Logo no disponible:',e);}
      hoja.mergeCells('A7:F7');pintar(7,1,`PERÍODO: ${resumen.desde} a ${resumen.hasta}`,'FF7944F5','FFFFFFFF',true);hoja.getRow(7).height=28;
      const indicadores=[['Ventas cobradas',resumen.ventas_cobradas],['Costo de productos',resumen.costo_productos],['Gastos operativos',resumen.gastos_operativos],['Utilidad operativa estimada',resumen.utilidad_operativa]];
      indicadores.forEach(([nombre,valor],i)=>{let r=9+i;hoja.mergeCells(`A${r}:C${r}`);hoja.mergeCells(`D${r}:F${r}`);pintar(r,1,nombre,'FF151937','FF95EEFC',true);let c=pintar(r,4,valor==null?'Sin datos':Number(valor),'FF111426','FFFFFFFF',true);if(valor!=null)c.numFmt='"$"#,##0.00;[Red]("$"#,##0.00)';c.alignment={horizontal:'right',vertical:'middle'};hoja.getRow(r).height=29;});
      hoja.mergeCells('A14:F14');pintar(14,1,resumen.lineas_sin_costo ? `ATENCIÓN: ${resumen.lineas_sin_costo} líneas sin costo histórico; utilidad no calculable.` : 'Utilidad estimada antes de impuestos y ajustes no registrados.','FF151937','FFD7DEF8');hoja.getRow(14).height=32;
      const encabezados=['Fecha','Categoría','Descripción','Monto','Observaciones','ID'];
      encabezados.forEach((n,i)=>pintar(17,i+1,n,'FF7944F5','FFFFFFFF',true));hoja.getRow(17).height=29;
      gastos.forEach((g,i)=>{const row=18+i;const fondo=i%2?'FF161A35':'FF111426';
        const vals=[g.fecha,textoSeguro(g.categoria),textoSeguro(g.descripcion),Number(g.monto),textoSeguro(g.observaciones),Number(g.id)];
        vals.forEach((v,j)=>{const c=pintar(row,j+1,v,fondo);if(j===3)c.numFmt='"$"#,##0.00';});hoja.getRow(row).height=27;
      });
      if(gastos.length)hoja.autoFilter={from:'A17',to:`F${17+gastos.length}`};
      const buffer=await libro.xlsx.writeBuffer();const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`TOKEN_Gastos_${desde}_${hasta}.xlsx`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    } catch(e) {console.error(e);setError('No se pudo exportar Excel. Revisa la consola.');}
    finally {setExportando(false);}
  }

  return <section className="admin-seccion token-gastos">
    <div className="admin-titulo"><h2>Gastos y utilidad operativa</h2><button type="button" className="admin-primario" onClick={exportarExcel} disabled={!resumen || cargando || exportando}><Download size={18}/>{exportando?'Generando...':'Descargar Excel'}</button></div>
    <div className="token-gastos-filtros">
      <label>Desde<input type="date" value={desde} onChange={e=>setDesde(e.target.value)}/></label>
      <label>Hasta<input type="date" value={hasta} onChange={e=>setHasta(e.target.value)}/></label>
      <button type="button" className="admin-primario" disabled={cargando} onClick={cargar}><RefreshCw size={17}/>{cargando?'Consultando...':'Consultar'}</button>
    </div>
    {error && <p className="admin-aviso" role="alert">{error}</p>}
    {aviso && <p role="status" className="token-gastos-exito">{aviso}</p>}
    {resumen && <>
      <div className="token-gastos-resumen">
        {[['Ventas cobradas',resumen.ventas_cobradas],['Costo de productos',resumen.costo_productos],['Gastos operativos',resumen.gastos_operativos],['Utilidad operativa estimada',resumen.utilidad_operativa]].map(([nombre,valor])=><div className="token-gastos-metrica" key={nombre}><span>{nombre}</span><strong>{dinero(valor)}</strong></div>)}
      </div>
      {resumen.lineas_sin_costo>0 && <p className="admin-aviso">Faltan {resumen.lineas_sin_costo} costos históricos. La utilidad no se presenta hasta completarlos.</p>}
      <p className="token-gastos-nota">El cálculo incluye pedidos pagados no cancelados y gastos fechados en el período elegido. No representa todavía utilidad neta después de impuestos.</p>
    </>}
    <form id="token-gasto-form" className="token-gastos-form" onSubmit={guardar}>
      <h3>{editando?'Editar gasto':'Registrar nuevo gasto'}</h3>
      <div className="token-gastos-campos">
        <label>Fecha<input required type="date" value={form.fecha} onChange={e=>setForm({...form,fecha:e.target.value})}/></label>
        <label>Categoría<select value={form.categoria} onChange={e=>setForm({...form,categoria:e.target.value})}>{CATEGORIAS.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Descripción<input required maxLength={250} value={form.descripcion} onChange={e=>setForm({...form,descripcion:e.target.value})} placeholder="Ej. Publicidad Instagram"/></label>
        <label>Monto (USD)<input required type="number" min="0.01" step="0.01" value={form.monto} onChange={e=>setForm({...form,monto:e.target.value})}/></label>
        <label className="token-gastos-observaciones">Observaciones<textarea maxLength={4000} rows={2} value={form.observaciones} onChange={e=>setForm({...form,observaciones:e.target.value})}/></label>
      </div>
      <div className="token-gastos-acciones"><button type="submit" className="admin-primario" disabled={guardando}><Plus size={17}/>{guardando?'Guardando...':editando?'Actualizar gasto':'Guardar gasto'}</button>{editando&&<button type="button" onClick={limpiar}>Cancelar edición</button>}</div>
    </form>
    <div className="admin-titulo"><h3>Gastos del período</h3><strong>{dinero(gastos.reduce((s,g)=>s+Number(g.monto),0))}</strong></div>
    <div className="admin-tabla-contenedor"><table className="admin-tabla"><thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Monto</th><th>Observaciones</th><th>Acciones</th></tr></thead><tbody>
      {gastos.map(g=><tr key={g.id}><td>{g.fecha}</td><td>{g.categoria}</td><td>{g.descripcion}</td><td>{dinero(g.monto)}</td><td>{g.observaciones || '—'}</td><td><button type="button" title="Editar" onClick={()=>editar(g)}><Pencil size={17}/></button><button type="button" title="Eliminar" onClick={()=>eliminar(g)}><Trash2 size={17}/></button></td></tr>)}
      {!gastos.length && <tr><td colSpan={6}>No hay gastos registrados en este período.</td></tr>}
    </tbody></table></div>
  </section>;
}
