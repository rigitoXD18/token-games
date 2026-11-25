import { useEffect, useState } from "react";
import { CORREO_COMERCIAL } from "./configComercial.js";
import { ShieldCheck, FileText, Truck, RotateCcw, LockKeyhole, HeartHandshake, ChevronDown, Mail, ArrowLeft } from "lucide-react";
import "./PoliticasToken.css";

// Antes del lanzamiento: completar razón social/RUC, domicilio comercial para
// notificaciones y confirmar plazos y prácticas reales de conservación de datos.
const DATOS = {
  nombreComercial: "TOKEN GAMES",
  responsable: "[COMPLETAR RAZÓN SOCIAL O NOMBRE DEL RESPONSABLE]",
  contacto: CORREO_COMERCIAL,
  ubicacion: "Quito, Ecuador",
  actualizado: "1 de noviembre de 2026"
};

const secciones = [
  {
    id: "terminos", titulo: "Términos y condiciones", Icono: FileText,
    articulos: [
      ["Tienda y destinatarios", "TOKEN GAMES comercializa videojuegos, consolas, accesorios, tarjetas de regalo y servicios de streaming, en formato físico y digital."],
      ["Pedidos", "El cliente envía una solicitud de compra mediante el catálogo. La aceptación final depende de la disponibilidad, la confirmación de los datos y las condiciones acordadas. La recepción de la solicitud no significa que el pago se haya recibido."],
      ["Precios y pagos", "Los precios visibles se expresan en dólares de los Estados Unidos de América. Cualquier costo adicional aplicable debe comunicarse antes de confirmar la compra. Una transferencia o depósito solo se considera pagado tras comprobar el ingreso efectivo."],
      ["Disponibilidad", "Si un producto ya no se encuentra disponible, informaremos al cliente antes de confirmar el pedido y coordinaremos la solución que corresponda."],
      ["Atención", `Para consultas o reclamos escríbenos a ${DATOS.contacto}.`]
    ]
  },
  {
    id: "privacidad", titulo: "Privacidad y protección de datos", Icono: LockKeyhole,
    articulos: [
      ["Responsable", `${DATOS.responsable}, bajo el nombre comercial ${DATOS.nombreComercial}, en ${DATOS.ubicacion}.`],
      ["Datos que tratamos", "Para atender pedidos podemos recibir nombre, teléfono, productos solicitados, observaciones, datos necesarios para entregas y referencias o comprobantes de pago."],
      ["Finalidades", "Gestionar consultas, pedidos, pagos, entregas, reclamos y obligaciones legales; proteger la seguridad de las operaciones."],
      ["Bases jurídicas", "Según el caso, el tratamiento se fundamenta en medidas precontractuales, ejecución contractual, obligaciones legales o consentimiento, cuando sea necesario."],
      ["Destinatarios y confidencialidad", "Solo el personal autorizado y los proveedores estrictamente necesarios para prestar el servicio deberán acceder a los datos, bajo medidas de confidencialidad y seguridad."],
      ["Conservación", "Conservaremos los datos durante el período necesario para atender las finalidades indicadas y cumplir obligaciones legales. Los plazos concretos deben documentarse en la política final del negocio."],
      ["Derechos", `Puedes solicitar acceso, rectificación, eliminación, oposición y otros derechos que correspondan bajo la legislación ecuatoriana escribiendo a ${DATOS.contacto}.`],
      ["Promociones", "Comprar o aceptar las condiciones no implica autorizar publicidad. Cuando sea necesario, solicitaremos consentimiento separado para comunicaciones comerciales."]
    ]
  },
  {
    id: "entregas", titulo: "Entregas físicas y digitales", Icono: Truck,
    articulos: [
      ["Coordinación", "Las entregas se coordinan directamente con cada cliente. La cobertura, el plazo y cualquier costo adicional se informarán antes de confirmar la compra."],
      ["Productos digitales", "Los códigos, gift cards y accesos a servicios de streaming se entregan por WhatsApp o correo una vez verificado el pago. Revisa la plataforma y la región indicadas antes de comprar."],
      ["Productos físicos", "Juegos, consolas y accesorios se envían a nivel nacional en empaque protegido. El envío es gratis en compras desde $35 USD."],
      ["Incidencias", `Si surge un problema con la entrega, comunícate a ${DATOS.contacto}.`]
    ]
  },
  {
    id: "devoluciones", titulo: "Cambios, devoluciones y garantías", Icono: RotateCcw,
    articulos: [
      ["Reclamos", "Puedes informar sobre productos defectuosos, equivocados, incompletos u otros inconvenientes relacionados con tu compra."],
      ["Códigos y cuentas", "Un código digital ya revelado o canjeado no puede devolverse, salvo que no funcione. Si un código o una cuenta presenta fallas, lo reemplazamos o te reembolsamos tras verificarlo. Esto no limita los derechos irrenunciables de los consumidores."],
      ["Productos físicos", "Juegos, consolas y accesorios deben conservar su empaque y accesorios originales para un cambio. Los defectos de fábrica se atienden según la garantía del fabricante."],
      ["Garantías y reembolsos", "Los reclamos y reembolsos que correspondan se gestionarán conforme a la normativa aplicable. Un reembolso solo se considerará realizado cuando el dinero se haya devuelto efectivamente."],
      ["Contacto", `Para iniciar una solicitud, escribe a ${DATOS.contacto} e indica el código de tu pedido.`]
    ]
  },
  {
    id: "uso", titulo: "Clasificación por edades y uso responsable", Icono: HeartHandshake,
    articulos: [
      ["Clasificación", "Cada juego indica su clasificación por edades (ESRB/PEGI) cuando aplica. Los menores de edad deben comprar con la supervisión de un adulto responsable."],
      ["Cuentas de streaming", "Las suscripciones se usan según los términos de cada plataforma. No compartas tus datos de acceso fuera de los perfiles asignados."],
      ["Marcas", "Los nombres y logotipos de plataformas, consolas y servicios pertenecen a sus respectivos dueños. TOKEN GAMES es un comercio independiente."]
    ]
  }
];

export default function PoliticasToken() {
  const [abierta, setAbierta] = useState("terminos");

  useEffect(() => {
    document.title = "Políticas y privacidad · TOKEN GAMES";
  }, []);

  return (
    <main className="pp22-pagina">
      <div className="pp22-contenedor">
        <a className="pp22-volver" href="/"><ArrowLeft size={18} /> Volver a la tienda</a>
        <header className="pp22-encabezado">
          <span className="pp22-sello"><ShieldCheck size={20} /> INFORMACIÓN Y CONFIANZA</span>
          <h1>Tu privacidad, <span>nuestra prioridad.</span></h1>
          <p>Conoce nuestras condiciones de compra, atención y protección de datos.</p>
        </header>
        <div className="pp22-aviso"><ShieldCheck size={20} /><span>Productos originales, entrega digital en minutos y soporte real por WhatsApp.</span></div>
        <div className="pp22-secciones">
          {secciones.map(({ id, titulo, Icono, articulos }) => (
            <section className={`pp22-seccion ${abierta === id ? "abierta" : ""}`} key={id}>
              <button className="pp22-boton" type="button" aria-expanded={abierta === id}
                aria-controls={`pp22-${id}`} onClick={() => setAbierta(abierta === id ? "" : id)}>
                <span className="pp22-icono"><Icono size={21} /></span>
                <strong>{titulo}</strong><ChevronDown size={20} />
              </button>
              {abierta === id && (
                <div id={`pp22-${id}`} className="pp22-contenido">
                  {articulos.map(([subtitulo, texto]) => (
                    <article key={subtitulo}><h2>{subtitulo}</h2><p>{texto}</p></article>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
        <footer className="pp22-pie">
          <Mail size={20} />
          <div><strong>¿Necesitas ayuda?</strong><p><a href={`mailto:${DATOS.contacto}`}>{DATOS.contacto}</a></p></div>
        </footer>
        <p className="pp22-actualizacion">Última actualización: {DATOS.actualizado}</p>
      </div>
    </main>
  );
}