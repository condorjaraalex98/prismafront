import { Ionicons } from "@expo/vector-icons";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, Platform } from "react-native";
import { Dropdown } from "react-native-element-dropdown";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://192.168.100.24:3000";
const MJM_BLUE = "#024885";

interface CatalogoItem {
  value: number | string;
  label: string;
}

interface CamposIpcopResponse {
  medios: CatalogoItem[];
  lugares: CatalogoItem[];
  consecuencias: CatalogoItem[];
  resultados: CatalogoItem[];
  relaciones: CatalogoItem[];
  registro?: any;
}

export interface AgresorDetalle {
  id_detalle_agresor?: number | string;
  nombre_agresor?: string;
  placa_agresor?: string;
  edad?: number | string;
  dni?: string;
  sexo?: "M" | "F" | "";
  tipo_edad?: "MAY" | "MEN" | "";
}

export interface VictimaDetalle {
  id_detalle_victima?: number | string;
  nombre_victima?: string;
  placa_victima?: string;
  edad?: number | string;
  id_relacion_v?: number | string;
  dni?: string;
  sexo?: "M" | "F" | "";
  tipo_edad?: "MAY" | "MEN" | "";
}

const listaEstados = [
  { id: 1, nombre: "PENDIENTE" },
  { id: 2, nombre: "VERIFICADO" },
  { id: 3, nombre: "SIPCOP" },
  { id: 4, nombre: "ANULADO" },
  { id: 5, nombre: "DCP" },
];

const listaArrestos = [
  { id: 1, nombre: "SI" },
  { id: 2, nombre: "NO" },
];

const listaPatrimonio = [
  { id: 1, nombre: "SI" },
  { id: 2, nombre: "NO" },
];

const listaEstadosDisponibles = [
  "PENDIENTE",
  "VERIFICADO",
  "SIPCOP",
  "ANULADO",
  "DCP",
];

const listaSubtiposPatrimonio = [
  "Autopartes / Vehículo",
  "Celular",
  "Hurto en Comercio / Tendero",
  "Bicicleta / Vehículo menor",
  "Pertenencias / Laptop",
  "Domicilio / Infraestructura",
  "Estafa / Extorsión",
  "Otro hecho patrimonial",
];

const mostrarAlerta = (mensaje: string, titulo = "Atención") => {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
};

const normalizeText = (text: string): string =>
  (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const parseFechaPeru = (fechaStr?: string | null): Date | null => {
  if (!fechaStr) return null;
  const s = String(fechaStr).trim();

  const matchDMY = s.match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (matchDMY) {
    const [, dd, mm, yyyy, hh = "00", mi = "00", ss = "00"] = matchDMY;
    const d = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(mi),
      Number(ss)
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const matchYMD = s.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (matchYMD) {
    const [, yyyy, mm, dd, hh = "00", mi = "00", ss = "00"] = matchYMD;
    const d = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(mi),
      Number(ss)
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
};

const esUrlSegura = (url?: string | null): boolean =>
  typeof url === "string" && /^https?:\/\//i.test(url.trim());

const normalizarTipoEdad = (valor: any): "MAY" | "MEN" | "" => {
  const v = String(valor ?? "").trim().toUpperCase();
  if (v === "M" || v === "MAY" || v === "MAYOR") return "MAY";
  if (v === "MEN" || v === "MENOR") return "MEN";
  return "";
};

const normalizarPersonaParaEditar = (persona: any, esVictima: boolean) => {
  const nombreCampo = esVictima ? "nombre_victima" : "nombre_agresor";
  const texto = String(
    persona?.[nombreCampo] ?? persona?.nombre ?? persona?.nombres ?? ""
  ).trim();

  const partes = texto.split("|").map((p) => p.trim());
  const dniTexto = partes.find((p) => /^DNI\s*:/i.test(p)) || "";
  const dniExtraido = dniTexto.replace(/^DNI\s*:/i, "").replace(/\D/g, "");
  const sexoTexto = partes.find((p) => /^(M|F)$/i.test(p)) || "";
  const edadTexto = partes.find((p) => /^(MAY|MEN|MAYOR|MENOR)$/i.test(p)) || "";

  const nombreLimpio = partes
    .filter(
      (p) =>
        !/^DNI\s*:/i.test(p) &&
        !/^(M|F)$/i.test(p) &&
        !/^(MAY|MEN|MAYOR|MENOR)$/i.test(p)
    )
    .join(" | ")
    .trim();

  return {
    ...persona,
    [nombreCampo]: nombreLimpio,
    dni: String(persona?.dni || dniExtraido).replace(/\D/g, ""),
    sexo: persona?.sexo || (sexoTexto.toUpperCase() === "M" || sexoTexto.toUpperCase() === "F" ? sexoTexto.toUpperCase() : ""),
    tipo_edad: normalizarTipoEdad(persona?.tipo_edad || edadTexto),
  };
};

const extraerFotos = (item: any): string[] => {
  if (!item) return [];
  let fotosArray: any[] = [];
  try {
    const fotosVal = item.fotos_json;
    if (fotosVal) {
      fotosArray = typeof fotosVal === "string" ? JSON.parse(fotosVal) : fotosVal;
    } else if (Array.isArray(item.lista_fotos)) {
      fotosArray = item.lista_fotos;
    } else if (Array.isArray(item.fotos)) {
      fotosArray = item.fotos;
    } else {
      fotosArray = [item.foto_1, item.foto_2, item.foto_3, item.foto_4].filter(Boolean);
    }
  } catch {
    fotosArray = [item.foto_1, item.foto_2, item.foto_3, item.foto_4].filter(Boolean);
  }

  return (Array.isArray(fotosArray) ? fotosArray : [])
    .map((f) => (typeof f === "string" ? f : f?.url_imagen || f?.url || ""))
    .filter((u) => esUrlSegura(u));
};

const asegurarHoraDateTimeLocal = (valor: string, esFin = false): string => {
  if (!valor) return "";
  const limpio = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    return `${limpio}T${esFin ? "23:59" : "00:00"}`;
  }
  if (/^\d{4}-\d{2}-\d{2}T$/.test(limpio)) {
    return `${limpio}${esFin ? "23:59" : "00:00"}`;
  }
  return limpio.slice(0, 16);
};

const formatearDateTimeSQL = (dtLocal: string, esFin = false): string => {
  if (!dtLocal) return "";
  const normalizado = asegurarHoraDateTimeLocal(dtLocal, esFin);
  const [fecha, horaRaw] = normalizado.split("T");
  if (!horaRaw) return `${fecha} ${esFin ? "23:59:59" : "00:00:00"}`;
  const hora = horaRaw.length === 5 ? `${horaRaw}:00` : horaRaw;
  return `${fecha} ${hora}`;
};

const normalizarInicioFinPorDefecto = (
  nuevoValor: string,
  valorAnterior: string,
  esFin: boolean
): string => {
  if (!nuevoValor) return "";
  const horaDefecto = esFin ? "23:59" : "00:00";

  if (/^\d{4}-\d{2}-\d{2}$/.test(nuevoValor)) {
    return `${nuevoValor}T${horaDefecto}`;
  }

  const [fechaNueva, horaNueva] = nuevoValor.split("T");
  const fechaAnterior = valorAnterior ? valorAnterior.split("T")[0] : "";

  if (!valorAnterior || fechaNueva !== fechaAnterior) {
    return `${fechaNueva}T${horaDefecto}`;
  }

  return `${fechaNueva}T${(horaNueva || horaDefecto).slice(0, 5)}`;
};

export default function ReportesWebScreen() {
  const [saving, setSaving] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState("Actualizando...");
  const [loading, setLoading] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [reportesCompletos, setReportesCompletos] = useState<any[]>([]);
  const [conteosPorEstado, setConteosPorEstado] = useState<Record<string, number>>({});
  const [esBusqueda12Horas, setEsBusqueda12Horas] = useState(true);
  const [modalConfirmacionOpen, setModalConfirmacionOpen] = useState(false);
  const [paginaActual, setPaginaActual] = useState(1);
  const [registrosPorPagina, setRegistrosPorPagina] = useState(25);
  const [totalRegistrosBD, setTotalRegistrosBD] = useState(0);

  const [modoSeleccionExportar, setModoSeleccionExportar] = useState(false);
  const [idsSeleccionados, setIdsSeleccionados] = useState<string[]>([]);
  const [busquedaPalabra, setBusquedaPalabra] = useState("");

  const hoy = new Date();
  const fechaHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  const fechaHoraHoy = `${fechaHoy}T23:59`;

  const [detalleSeleccionado, setDetalleSeleccionado] = useState<any | null>(null);
  const [registroEditar, setRegistroEditar] = useState<any | null>(null);
  const [listaUbicaciones, setListaUbicaciones] = useState<CatalogoItem[]>([]);
  const [listaModalidadesDisponibles, setListaModalidadesDisponibles] = useState<string[]>([]);

  const [fechaReporteInicio, setFechaReporteInicio] = useState("");
  const [fechaReporteFin, setFechaReporteFin] = useState("");
  const [fechaEventoInicio, setFechaEventoInicio] = useState("");
  const [fechaEventoFin, setFechaEventoFin] = useState("");
  const [patrimonioFiltro, setPatrimonioFiltro] = useState("");
  const [arrestoFiltro, setArrestoFiltro] = useState("");
  const [soloRoboHurto, setSoloRoboHurto] = useState(false);
  const [subtipoPatrimonioFiltro, setSubtipoPatrimonioFiltro] = useState("");
  const [busquedaModalidadFiltro, setBusquedaModalidadFiltro] = useState("");

  const [listaMedios, setListaMedios] = useState<CatalogoItem[]>([]);
  const [listaUbisipcop, setListaUbisipcop] = useState<CatalogoItem[]>([]);
  const [listaConsecuencias, setListaConsecuencias] = useState<CatalogoItem[]>([]);
  const [listaResultados, setListaResultados] = useState<CatalogoItem[]>([]);
  const [listaRelaciones, setListaRelaciones] = useState<CatalogoItem[]>([]);

  const [modalidadesSeleccionadas, setModalidadesSeleccionadas] = useState<string[]>([]);
  const [estadosSeleccionados, setEstadosSeleccionados] = useState<string[]>([]);
  const [dropdownModalidadesOpen, setDropdownModalidadesOpen] = useState(false);
  const [dropdownEstadosOpen, setDropdownEstadosOpen] = useState(false);

  const [filtrosAplicados, setFiltrosAplicados] = useState({
    fechaReporteInicio: "",
    fechaReporteFin: "",
    fechaEventoInicio: "",
    fechaEventoFin: "",
    patrimonio: "",
    arresto: "",
    roboHurto: false,
    subtipo: "",
    modalidades: [] as string[],
    estados: [] as string[],
    palabra: "", // 👈 NUEVO
  });

  const isMountedRef = useRef(true);
  const savingRef = useRef(false);
  const exportandoExcelRef = useRef(false);
  const listAbortRef = useRef<AbortController | null>(null);
  const camposAbortRef = useRef<AbortController | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const camposCargadosRef = useRef(false);

  const limpiarTimers = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      limpiarTimers();
      listAbortRef.current?.abort();
      camposAbortRef.current?.abort();
    };
  }, [limpiarTimers]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    fetch(`${API_URL}/catalogos/modalidad`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isMountedRef.current) return;
        const lista = Array.isArray(data) ? data : data?.data || [];
        const items: CatalogoItem[] = lista.map((m: any) => ({
          value: m.value ?? m.id,
          label: String(m.label ?? m.nombre ?? "").trim(),
        }));
        setListaUbicaciones(items);
        setListaModalidadesDisponibles(items.map((m) => m.label).filter(Boolean));
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("Error al cargar modalidades:", err);
        }
      })
      .finally(() => clearTimeout(timer));

    return () => controller.abort();
  }, []);

  const fetchCamposIpcop = useCallback(async (idOcurrencia?: string) => {
    camposAbortRef.current?.abort();
    const controller = new AbortController();
    camposAbortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const url = idOcurrencia
        ? `${API_URL}/catalogos/camposipcop?id=${encodeURIComponent(idOcurrencia)}`
        : `${API_URL}/catalogos/camposipcop`;

      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: CamposIpcopResponse = await response.json();

      if (!isMountedRef.current) return;

      if (!camposCargadosRef.current || (data.medios?.length ?? 0) > 0) {
        camposCargadosRef.current = true;
        setListaMedios(data.medios || []);
        setListaUbisipcop(data.lugares || []);
        setListaConsecuencias(data.consecuencias || []);
        setListaResultados(data.resultados || []);
        setListaRelaciones(data.relaciones || []);
      }

      if (idOcurrencia && data.registro) {
        const reg = data.registro;
        setRegistroEditar((prev: any) => {
          if (!prev) return prev;
          const fusionado = {
            ...prev,
            ...reg,
            id_resultado: prev.id_resultado ?? reg.id_resultado_real ?? null,
            id_consecuencia: prev.id_consecuencia ?? reg.id_consecuencia_real ?? null,
            id_lugarsip: prev.id_lugarsip ?? reg.id_lugar_real ?? null,
            id_medio: prev.id_medio ?? reg.id_medio_real ?? null,
          };
          const tieneInv =
            (fusionado.victimas?.length || 0) > 0 ||
            (fusionado.agresores?.length || 0) > 0;
          return {
            ...fusionado,
            identificado:
              fusionado.identificado ||
              (tieneInv ? "IDENTIFICADO" : "NO_IDENTIFICADO"),
          };
        });
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error al cargar los campos SIPCOP:", error);
      }
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const fetchOcurrencias = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 20000);

    setLoading(true);
    try {
      let url = `${API_URL}/ocurrencias/listar/tablasipcop-avanzado?page=${paginaActual}&limit=${registrosPorPagina}`;

// Y JUSTO DEBAJO AGREGA ESTO:f
if (filtrosAplicados.palabra) {
  url += `&q_general=${encodeURIComponent(filtrosAplicados.palabra)}`;
}
      if (filtrosAplicados.fechaReporteInicio) {
        url += `&fecha_reporte_inicio=${encodeURIComponent(
          formatearDateTimeSQL(filtrosAplicados.fechaReporteInicio, false)
        )}`;
      }
      if (filtrosAplicados.fechaReporteFin) {
        url += `&fecha_reporte_fin=${encodeURIComponent(
          formatearDateTimeSQL(filtrosAplicados.fechaReporteFin, true)
        )}`;
      }
      if (filtrosAplicados.fechaEventoInicio) {
        url += `&fecha_evento_inicio=${encodeURIComponent(
          filtrosAplicados.fechaEventoInicio
        )}`;
      }
      if (filtrosAplicados.fechaEventoFin) {
        url += `&fecha_evento_fin=${encodeURIComponent(
          filtrosAplicados.fechaEventoFin
        )}`;
      }
      if (filtrosAplicados.patrimonio) {
        url += `&patrimonio=${encodeURIComponent(filtrosAplicados.patrimonio)}`;
      }
      if (filtrosAplicados.arresto) {
        url += `&arresto=${encodeURIComponent(filtrosAplicados.arresto)}`;
      }
      if (filtrosAplicados.roboHurto) {
        url += `&delito=robo_hurto`;
        if (filtrosAplicados.subtipo) {
          url += `&subtipo=${encodeURIComponent(filtrosAplicados.subtipo)}`;
        }
      }

      if (filtrosAplicados.modalidades.length > 0) {
        url += `&modalidades=${encodeURIComponent(
          filtrosAplicados.modalidades.join(",")
        )}`;
      }
      if (filtrosAplicados.estados.length > 0) {
        url += `&estados=${encodeURIComponent(
          filtrosAplicados.estados.join(",")
        )}`;
      }

      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();

      if (!isMountedRef.current) return;

      if (json && json.success) {
        setReportesCompletos(json.data || []);
        setTotalRegistrosBD(json.total || 0);
        setConteosPorEstado(json.conteosPorEstado || {});
        setEsBusqueda12Horas(Boolean(json.es12Horas));
      } else {
        setReportesCompletos([]);
        setTotalRegistrosBD(0);
        setConteosPorEstado({});
        setEsBusqueda12Horas(false);
      }
    } catch (error: any) {
      if (error?.name === "AbortError") return;
      console.error("Error al obtener registros:", error);
      if (isMountedRef.current) {
        setReportesCompletos([]);
        setTotalRegistrosBD(0);
      }
    } finally {
      clearTimeout(timer);
      if (listAbortRef.current === controller && isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [paginaActual, registrosPorPagina, filtrosAplicados]);

  useEffect(() => {
    fetchOcurrencias();
  }, [fetchOcurrencias]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    if (!dropdownModalidadesOpen && !dropdownEstadosOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest("#dropdown-modalidades-container")) {
        setDropdownModalidadesOpen(false);
      }
      if (!target.closest("#dropdown-estados-container")) {
        setDropdownEstadosOpen(false);
      }
    };
    window.addEventListener("click", handleClickOutside);
    return () => window.removeEventListener("click", handleClickOutside);
  }, [dropdownModalidadesOpen, dropdownEstadosOpen]);

  const reportesFiltradosPalabra = useMemo(() => {
    const terms = normalizeText(busquedaPalabra)
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (terms.length === 0) return reportesCompletos;

    return reportesCompletos.filter((item) => {
      const blob = normalizeText(
        [
          item.id_ocurrencia,
          item.codigo_seguimiento,
          item.fecha_reporte,
          item.fecha_evento,
          item.hora_alerta,
          item.hora_llegada,
          item.hora_repliegue,
          item.modalidad_nombre,
          item.subtipo_patrimonio,
          item.persona_nombre_completo,
          item.persona_dni,
          item.origen_descripcion,
          item.tipo_patrullaje_nombre,
          item.mod_patrullaje_nombre,
          item.placa_con_tipo,
          item.vehiculo_placa,
          item.pnp_nombre_completo,
          item.pnp_datos,
          item.nombre_lugar,
          item.referencia,
          item.resultado_des,
          item.consecuencia_des,
          item.lugar_des,
          item.medio_des,
          item.nombre_informante,
          item.numero_telefono,
          item.unidad_encargada,
          item.victimas_nombres,
          item.nombre_victima,
          item.victimas_edades,
          item.edad_victima,
          item.victimas_placas,
          item.placa_victima,
          item.victimas_relacion,
          item.agresores_nombres,
          item.nombre_agresor,
          item.agresores_edades,
          item.edad_agresor,
          item.agresores_placas,
          item.placa_agresor,
          item.ocurrencia_descripcion,
          item.patrimonio_real,
          item.arresto_ciudadano,
          item.estado,
        ]
          .filter((v) => v !== null && v !== undefined && v !== "")
          .join(" ")
      );
      return terms.every((t) => blob.includes(t));
    });
  }, [reportesCompletos, busquedaPalabra]);

  const modalidadesFiltradasDropdown = useMemo(() => {
    const terms = normalizeText(busquedaModalidadFiltro)
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (terms.length === 0) return listaModalidadesDisponibles;
    return listaModalidadesDisponibles.filter((mod) => {
      const norm = normalizeText(mod);
      return terms.every((t) => norm.includes(t));
    });
  }, [listaModalidadesDisponibles, busquedaModalidadFiltro]);

const idsVisibles = useMemo(
  () => reportesCompletos.map((r) => String(r.id_ocurrencia)),
  [reportesCompletos]
);

  const todosVisiblesMarcados =
    idsVisibles.length > 0 &&
    idsVisibles.every((id) => idsSeleccionados.includes(id));

  const toggleSeleccionFila = (id: string) => {
    setIdsSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSeleccionarTodosVisibles = () => {
    if (todosVisiblesMarcados) {
      setIdsSeleccionados((prev) =>
        prev.filter((id) => !idsVisibles.includes(id))
      );
    } else {
      setIdsSeleccionados((prev) =>
        Array.from(new Set([...prev, ...idsVisibles]))
      );
    }
  };

  // 1. FUNCIÓN DE DESCARGA: Puede descargar por IDs o por Rango de Fechas Completo
  const ejecutarDescargaExcel = async (idsAExportar?: string[]) => {
    if (exportandoExcelRef.current) return;
    exportandoExcelRef.current = true;
    setExportandoExcel(true);

    let downloadUrl = "";
    try {
      const params = new URLSearchParams();

      // MODO A: Si enviamos IDs específicos marcados a mano
      if (idsAExportar && idsAExportar.length > 0) {
        params.set("ids", idsAExportar.join(","));
      } 
      // MODO B: Descarga TODO el resultado de la búsqueda (todas las páginas juntas)
      else {
        if (filtrosAplicados.fechaReporteInicio) {
          params.set("fecha_inicio", formatearDateTimeSQL(filtrosAplicados.fechaReporteInicio, false));
        } else if (filtrosAplicados.fechaEventoInicio) {
          params.set("fecha_inicio", filtrosAplicados.fechaEventoInicio);
        } else {
          // Si no hay fechas, usa las últimas 12 horas por defecto
          const hace12Horas = new Date(Date.now() - 12 * 60 * 60 * 1000);
          params.set("fecha_inicio", hace12Horas.toISOString().slice(0, 19).replace("T", " "));
        }

        if (filtrosAplicados.fechaReporteFin) {
          params.set("fecha_fin", formatearDateTimeSQL(filtrosAplicados.fechaReporteFin, true));
        } else if (filtrosAplicados.fechaEventoFin) {
          params.set("fecha_fin", filtrosAplicados.fechaEventoFin);
        } else {
          params.set("fecha_fin", new Date().toISOString().slice(0, 19).replace("T", " "));
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 40000);

      const response = await fetch(
        `${API_URL}/ocurrencias/exportar-excel-total?${params.toString()}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);

      if (!response.ok) {
        let msg = "No se pudo generar el archivo Excel.";
        try {
          const errJson = await response.json();
          if (errJson?.message) msg = errJson.message;
        } catch {}
        mostrarAlerta(msg, "Error de exportación");
        return;
      }

      const blob = await response.blob();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = `Reporte_SIPCOP_Total_${Date.now()}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (error: any) {
      console.error("Error exportando Excel:", error);
      mostrarAlerta(
        error?.name === "AbortError"
          ? "La descarga tardó demasiado tiempo. Intente con un rango de fechas más corto."
          : "Error de conexión al exportar el archivo Excel.",
        "Fallo de conexión"
      );
    } finally {
      if (downloadUrl && typeof window !== "undefined") {
        window.URL.revokeObjectURL(downloadUrl);
      }
      exportandoExcelRef.current = false;
      if (isMountedRef.current) setExportandoExcel(false);
    }
  };

  // 2. BOTÓN DE EXPORTAR CON ALERTA PREVENTIVA DE LOS 2,000 REGISTROS
// A. DESCARGAR ABSOLUTAMENTE TODO LO DE LA BÚSQUEDA (TODAS LAS PÁGINAS)
  const handleDescargarTodo = () => {
    if (exportandoExcelRef.current) return;

    if (totalRegistrosBD === 0) {
      mostrarAlerta("No hay registros en la búsqueda actual para exportar.", "Sin datos");
      return;
    }

    if (totalRegistrosBD > 2000) {
      mostrarAlerta(
        `Tu búsqueda encontró ${totalRegistrosBD.toLocaleString()} registros.\n\n` +
        `Para proteger el servidor (512 MB de RAM), el límite máximo permitido es de 2,000 registros por descarga.\n\n` +
        `Por favor, acorta el rango de fechas (por ejemplo, por semanas o días) para que no se te quede ningún dato afuera.`,
        "Límite de 2,000 excedido"
      );
      return;
    }

    // Descarga todo el resultado del filtro directo desde MySQL
    ejecutarDescargaExcel();
  };

  // B. DESCARGAR ÚNICAMENTE LOS 3 O 4 REGISTROS MARCADOS A MANO
  const handleDescargarSoloSeleccionados = () => {
    if (exportandoExcelRef.current) return;

    if (idsSeleccionados.length === 0) {
      mostrarAlerta(
        "Por favor marca las casillas de los 3 o 4 registros específicos que deseas exportar.",
        "Ningún registro marcado"
      );
      return;
    }

    if (idsSeleccionados.length > 2000) {
      mostrarAlerta(
        `Has seleccionado ${idsSeleccionados.length} registros. El límite máximo es de 2,000.`,
        "Límite excedido"
      );
      return;
    }

    // Descarga únicamente los IDs que marcaste con el mouse
    ejecutarDescargaExcel(idsSeleccionados);
  };
  const handleGuardarCambios = async () => {
    if (!registroEditar || savingRef.current) return;

    savingRef.current = true;
    limpiarTimers();
    setSaving(true);
    setUploadProgress(0);
    setUploadStatus("Actualizando...");
    setIsFinished(false);

    intervalRef.current = setInterval(() => {
      setUploadProgress((p) => (p < 90 ? p + 10 : p));
    }, 100);

    const controller = new AbortController();
    const requestTimeout = setTimeout(() => controller.abort(), 25000);
useEffect(() => {

if (!tieneFechasSeleccionadas && busquedaPalabra) {

setBusquedaPalabra("");

}

}, [tieneFechasSeleccionadas, busquedaPalabra]); 
    const prepararPersonaBD = (persona: any, esVictima: boolean) => {
      const campoNombre = esVictima ? "nombre_victima" : "nombre_agresor";
      const campoPlaca = esVictima ? "placa_victima" : "placa_agresor";

      const nombre = String(persona[campoNombre] || "")
        .split("|")[0]
        .trim()
        .toUpperCase();
      const dni = String(persona.dni || "").replace(/\D/g, "").trim();
      const sexoRaw = String(persona.sexo || "").trim().toUpperCase();
      const sexo = sexoRaw === "M" || sexoRaw === "F" ? sexoRaw : "";
      const tipoEdad = normalizarTipoEdad(persona.tipo_edad);

      const partes = [
        nombre,
        dni ? `DNI: ${dni}` : "",
        sexo,
        tipoEdad,
      ].filter(Boolean);

      return {
        ...persona,
        [campoNombre]: partes.join(" | "),
        [campoPlaca]: String(persona[campoPlaca] || "").trim().toUpperCase(),
      };
    };

    const victimasBD = (registroEditar.victimas || []).map((v: any) =>
      prepararPersonaBD(v, true)
    );

    const agresoresBD = (registroEditar.agresores || []).map((a: any) =>
      prepararPersonaBD(a, false)
    );

    try {
      const response = await fetch(
        `${API_URL}/ocurrencias/editarseguro-sipcop/${registroEditar.id_ocurrencia}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id_modalidad: registroEditar.id_modalidad,
            id_resultado_real: registroEditar.id_resultado,
            id_consecuencia_real: registroEditar.id_consecuencia,
            id_lugar_real: registroEditar.id_lugarsip,
            id_medio_real: registroEditar.id_medio,
            estado: registroEditar.estado,
            patrimonio_real: registroEditar.patrimonio_real,
            arresto_ciudadano: registroEditar.arresto_ciudadano,
            victimas: victimasBD,
            agresores: agresoresBD,
          }),
          signal: controller.signal,
        }
      );

      let data: any = {};
      try {
        data = await response.json();
      } catch {}

      limpiarTimers();
      if (!isMountedRef.current) return;

      if (response.ok && data.success) {
        setUploadProgress(100);
        setUploadStatus("¡Correcto!");
        setIsFinished(true);

        timeoutRef.current = setTimeout(() => {
          if (!isMountedRef.current) return;
          savingRef.current = false;
          setSaving(false);
          setRegistroEditar(null);
          fetchOcurrencias();
        }, 500);
      } else {
        savingRef.current = false;
        setSaving(false);
        mostrarAlerta(
          "Error del servidor: " + (data.error || "No se pudo actualizar"),
          "Error de guardado"
        );
      }
    } catch (error: any) {
      limpiarTimers();
      if (!isMountedRef.current) return;
      savingRef.current = false;
      setSaving(false);
      console.error("Error de conexión:", error);
      mostrarAlerta(
        error?.name === "AbortError"
          ? "El servidor tardó demasiado en responder."
          : "No se pudo conectar con el servidor.",
        "Error de red"
      );
    } finally {
      clearTimeout(requestTimeout);
    }
  };

  const tieneFechasSeleccionadas = useMemo(() => {
    const hayFechasReporte = Boolean(fechaReporteInicio && fechaReporteFin);
    const hayFechasEvento = Boolean(fechaEventoInicio && fechaEventoFin);
    return hayFechasReporte || hayFechasEvento;
  }, [fechaReporteInicio, fechaReporteFin, fechaEventoInicio, fechaEventoFin]);
const puedeBuscar = useMemo(() => {
  return tieneFechasSeleccionadas || busquedaPalabra.trim().length >= 3;
}, [tieneFechasSeleccionadas, busquedaPalabra]);
  const formatearFechaDDMMYYYY = (fechaStr: string) => {
    if (!fechaStr) return "";
    const d = parseFechaPeru(fechaStr);
    if (!d) return fechaStr;
    return `${String(d.getDate()).padStart(2, "0")}/${String(
      d.getMonth() + 1
    ).padStart(2, "0")}/${d.getFullYear()}`;
  };

  const formatearFechaHoraDDMMYYYY = (fechaStr: string) => {
    if (!fechaStr) return "";
    const d = parseFechaPeru(fechaStr);
    if (!d) return fechaStr;
    return `${String(d.getDate()).padStart(2, "0")}/${String(
      d.getMonth() + 1
    ).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(
      2,
      "0"
    )}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const labelNormMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of listaUbicaciones) {
      if (item?.label && !map.has(item.label)) {
        map.set(item.label, normalizeText(item.label));
      }
    }
    return map;
  }, [listaUbicaciones]);

  const filtroModalidadOptimizado = useCallback(
    (keyword: string, label: string) => {
      const terms = normalizeText(keyword).trim().split(/\s+/).filter(Boolean);
      if (terms.length === 0) return true;
      const cleanLabel = labelNormMap.get(label) ?? normalizeText(label);
      return terms.every((w) => cleanLabel.includes(w));
    },
    [labelNormMap]
  );

  const totalPaginas = useMemo(() => {
    const paginas = Math.ceil(totalRegistrosBD / registrosPorPagina);
    return paginas > 0 ? paginas : 1;
  }, [totalRegistrosBD, registrosPorPagina]);

  const toggleModalidadFiltro = (mod: string) => {
    setModalidadesSeleccionadas((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const toggleEstadoFiltro = (est: string) => {
    setEstadosSeleccionados((prev) =>
      prev.includes(est) ? prev.filter((e) => e !== est) : [...prev, est]
    );
  };

  const handleEjecutarBusqueda = () => {
  if (!puedeBuscar) return; // 👈 Cambia tieneFechasSeleccionadas por puedeBuscar
    const repIni = fechaReporteInicio
      ? asegurarHoraDateTimeLocal(fechaReporteInicio, false)
      : "";
    const repFin = fechaReporteFin
      ? asegurarHoraDateTimeLocal(fechaReporteFin, true)
      : "";

    if (repIni && repFin && repIni > repFin) {
      mostrarAlerta(
        "La fecha y hora de inicio de registro no puede ser posterior a la fecha fin.",
        "Rango inválido"
      );
      return;
    }

    if (fechaEventoInicio && fechaEventoFin && fechaEventoInicio > fechaEventoFin) {
      mostrarAlerta(
        "La fecha de inicio de ocurrencia no puede ser mayor a la fecha fin.",
        "Rango inválido"
      );
      return;
    }

    setDropdownModalidadesOpen(false);
    setDropdownEstadosOpen(false);
    setIdsSeleccionados([]);
    setPaginaActual(1);
    setFiltrosAplicados({
      fechaReporteInicio: repIni,
      fechaReporteFin: repFin,
      fechaEventoInicio: fechaEventoInicio.trim(),
      fechaEventoFin: fechaEventoFin.trim(),
      patrimonio: patrimonioFiltro.trim(),
      arresto: arrestoFiltro.trim(),
      roboHurto: soloRoboHurto,
      subtipo: soloRoboHurto ? subtipoPatrimonioFiltro.trim() : "",
      modalidades: [...modalidadesSeleccionadas],
      estados: [...estadosSeleccionados],
     palabra: busquedaPalabra.trim(), // 👈 NUEVO
    });
  };

  const handleLimpiarFiltros = () => {
    setFechaReporteInicio("");
    setFechaReporteFin("");
    setFechaEventoInicio("");
    setFechaEventoFin("");
    setPatrimonioFiltro("");
    setArrestoFiltro("");
    setSoloRoboHurto(false);
    setSubtipoPatrimonioFiltro("");
    setBusquedaModalidadFiltro("");
    setBusquedaPalabra("");
    setModalidadesSeleccionadas([]);
    setEstadosSeleccionados([]);
    setIdsSeleccionados([]);
    setModoSeleccionExportar(false);
    setDropdownModalidadesOpen(false);
    setDropdownEstadosOpen(false);
    setPaginaActual(1);

    setFiltrosAplicados({
      fechaReporteInicio: "",
      fechaReporteFin: "",
      fechaEventoInicio: "",
      fechaEventoFin: "",
      patrimonio: "",
      arresto: "",
      roboHurto: false,
      subtipo: "",
      modalidades: [],
      estados: [],
      palabra: "", // 👈 NUEVO
    });
  };

  const cantidadFiltrosActivos = useMemo(() => {
    let count = 0;
    if (fechaReporteInicio || fechaReporteFin) count++;
    if (fechaEventoInicio || fechaEventoFin) count++;
    if (patrimonioFiltro) count++;
    if (arrestoFiltro) count++;
    if (soloRoboHurto) count++;
    if (soloRoboHurto && subtipoPatrimonioFiltro) count++;
    if (modalidadesSeleccionadas.length > 0)
      count += modalidadesSeleccionadas.length;
    if (estadosSeleccionados.length > 0) count += estadosSeleccionados.length;
    if (busquedaPalabra.trim()) count++;
    return count;
  }, [
    fechaReporteInicio,
    fechaReporteFin,
    fechaEventoInicio,
    fechaEventoFin,
    patrimonioFiltro,
    arrestoFiltro,
    soloRoboHurto,
    subtipoPatrimonioFiltro,
    modalidadesSeleccionadas,
    estadosSeleccionados,
    busquedaPalabra,
  ]);

  return (
    <div style={styles.container}>
      <style>{`
        @media (max-width: 760px) {
          .modal-editar-overlay {
            padding: 4px !important;
            align-items: flex-start !important;
          }
          .modal-editar-box {
            width: 100% !important;
            max-width: 100% !important;
            max-height: calc(100dvh - 8px) !important;
            margin: 0 auto !important;
            border-radius: 7px !important;
          }
          .modal-editar-body {
            padding: 8px !important;
            overflow-x: hidden !important;
          }
          .modal-editar-grid {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) !important;
            width: 100% !important;
            min-width: 0 !important;
          }
          .modal-editar-grid > * {
            width: 100% !important;
            min-width: 0 !important;
          }
        }
        .link-evidencia-foto:hover {
          background-color: #f1f5f9 !important;
          border-color: #024885 !important;
          color: #024885 !important;
        }
        .link-evidencia-foto:hover + .tooltip-miniatura,
        .tooltip-miniatura:hover,
        .link-evidencia-edicion:hover + .tooltip-miniatura-edicion,
        .tooltip-miniatura-edicion:hover {
          display: block !important;
        }
        .fila-ocurrencia:hover {
          background-color: #f8fafc !important;
        }
      `}</style>

      {/* CABECERA DINÁMICA */}
      <div style={styles.header}>
        <h2
          style={{
            color: MJM_BLUE,
            margin: 0,
            fontWeight: 700,
            fontSize: "18px",
          }}
        >
          {esBusqueda12Horas
            ? `Total Registros (Últimas 12 horas): ${totalRegistrosBD} registros`
            : `Total Registros: ${totalRegistrosBD} registros`}
        </h2>

       <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          
          {/* BOTÓN ACTUALIZAR */}
          <button
            type="button"
            onClick={() => fetchOcurrencias()}
            disabled={loading}
            style={{ ...styles.btnRefresh, opacity: loading ? 0.6 : 1 }}
            title="Volver a consultar"
          >
            <Ionicons name="refresh" size={14} color={MJM_BLUE} />
            <span style={{ fontWeight: 600 }}>{loading ? "Actualizando..." : "Actualizar"}</span>
          </button>

          {/* MODO SELECCIÓN MANUAL: CANCELAR O ACTIVAR */}
          {modoSeleccionExportar ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setModoSeleccionExportar(false);
                  setIdsSeleccionados([]);
                }}
                style={styles.btnCancelExport}
              >
                Cancelar casillas
              </button>

              {/* BOTÓN PARA DESCARGAR SOLO LOS 3 O 4 SELECCIONADOS */}
              <button
                type="button"
                onClick={handleDescargarSoloSeleccionados}
                disabled={exportandoExcel || idsSeleccionados.length === 0}
                style={{
                  ...styles.btnExcel,
                  backgroundColor: idsSeleccionados.length > 0 ? "#024885" : "#94a3b8",
                  cursor: idsSeleccionados.length > 0 ? "pointer" : "not-allowed",
                }}
              >
                <Ionicons name="checkbox-outline" size={14} color="#ffffff" />
                <span style={{ fontWeight: 600 }}>
                  {exportandoExcel
                    ? "Descargando..."
                    : `Descargar Seleccionados (${idsSeleccionados.length})`}
                </span>
              </button>
            </>
          ) : (
            <>
              {/* BOTÓN PARA ACTIVAR CASILLAS SI QUIERES ELEGIR 3 O 4 */}
              <button
                type="button"
                onClick={() => setModoSeleccionExportar(true)}
                style={styles.btnRefresh}
                title="Activar casillas para elegir registros específicos"
              >
                <Ionicons name="checkbox-outline" size={14} color={MJM_BLUE} />
                <span style={{ fontWeight: 600 }}>Elegir específicos</span>
              </button>

              {/* BOTÓN PARA DESCARGAR ABSOLUTAMENTE TODA LA BÚSQUEDA */}
              <button
                type="button"
                onClick={handleDescargarTodo}
                disabled={exportandoExcel || totalRegistrosBD === 0}
                style={{
                  ...styles.btnExcel,
                  opacity: exportandoExcel || totalRegistrosBD === 0 ? 0.6 : 1,
                }}
                title="Descarga todas las páginas de la búsqueda en un solo Excel"
              >
                <Ionicons name="download-outline" size={14} color="#ffffff" />
                <span style={{ fontWeight: 600 }}>
                  {exportandoExcel ? "Generando..." : `Descargar Todo (${totalRegistrosBD})`}
                </span>
              </button>
            </>
          )}

        </div>
      </div>

      {/* PANEL DE FILTROS */}
      <div style={styles.filterCard}>
        <div style={styles.filterRow}>
          <div>
            <label style={styles.filterLabel}>FECHA Y HORA REGISTRO:</label>
            <div
              style={{
                display: "flex",
                gap: "6px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <input
                type="datetime-local"
                max={fechaHoraHoy}
                value={fechaReporteInicio ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setFechaReporteInicio((prev) => {
                    const normalizado = normalizarInicioFinPorDefecto(val, prev, false);
                    if (normalizado && !fechaReporteFin) {
                      const soloFecha = normalizado.split("T")[0];
                      setFechaReporteFin(`${soloFecha}T23:59`);
                    }
                    return normalizado;
                  });
                }}
                style={styles.inputDate}
              />
              <span>-</span>
              <input
                type="datetime-local"
                max={fechaHoraHoy}
                value={fechaReporteFin ?? ""}
                onChange={(e) =>
                  setFechaReporteFin((prev) =>
                    normalizarInicioFinPorDefecto(e.target.value, prev, true)
                  )
                }
                style={styles.inputDate}
              />
            </div>
          </div>

          <div>
            <label style={styles.filterLabel}>FECHA OCURRENCIA:</label>
            <div
              style={{
                display: "flex",
                gap: "6px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <input
                type="date"
                max={fechaHoy}
                value={fechaEventoInicio ?? ""}
                onChange={(e) => setFechaEventoInicio(e.target.value)}
                style={styles.inputDate}
              />
              <span>-</span>
              <input
                type="date"
                max={fechaHoy}
                value={fechaEventoFin ?? ""}
                onChange={(e) => setFechaEventoFin(e.target.value)}
                style={styles.inputDate}
              />
            </div>
          </div>

          <div>
            <label style={styles.filterLabel}>PATRIMONIO:</label>
            <select
              value={patrimonioFiltro ?? ""}
              onChange={(e) => setPatrimonioFiltro(e.target.value)}
              disabled={!tieneFechasSeleccionadas}
              style={{
                ...styles.selectRows,
                opacity: tieneFechasSeleccionadas ? 1 : 0.5,
                cursor: tieneFechasSeleccionadas ? "pointer" : "not-allowed",
              }}
            >
              <option value="">TODOS</option>
              <option value="SI">SI</option>
              <option value="NO">NO</option>
            </select>
          </div>

          <div>
            <label style={styles.filterLabel}>ARRESTO:</label>
            <select
              value={arrestoFiltro ?? ""}
              onChange={(e) => setArrestoFiltro(e.target.value)}
              disabled={!tieneFechasSeleccionadas}
              style={{
                ...styles.selectRows,
                opacity: tieneFechasSeleccionadas ? 1 : 0.5,
                cursor: tieneFechasSeleccionadas ? "pointer" : "not-allowed",
              }}
            >
              <option value="">TODOS</option>
              <option value="SI">SI</option>
              <option value="NO">NO</option>
            </select>
          </div>

          <div>
            <label style={styles.filterLabel}>DELITO DESCRIPCIÓN:</label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "11px",
                fontWeight: "400",
                cursor: tieneFechasSeleccionadas ? "pointer" : "not-allowed",
                marginTop: "6px",
                opacity: tieneFechasSeleccionadas ? 1 : 0.5,
              }}
            >
              <input
                type="checkbox"
                checked={soloRoboHurto}
                disabled={!tieneFechasSeleccionadas}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSoloRoboHurto(checked);
                  if (!checked) setSubtipoPatrimonioFiltro("");
                }}
              />
              Robo / Hurto
            </label>
          </div>

          {soloRoboHurto && (
            <div>
              <label style={styles.filterLabel}>SUBTIPO PATRIMONIO:</label>
              <select
                value={subtipoPatrimonioFiltro}
                onChange={(e) => setSubtipoPatrimonioFiltro(e.target.value)}
                disabled={!tieneFechasSeleccionadas}
                style={{
                  ...styles.selectRows,
                  opacity: tieneFechasSeleccionadas ? 1 : 0.5,
                  cursor: tieneFechasSeleccionadas ? "pointer" : "not-allowed",
                }}
              >
                <option value="">TODOS LOS SUBTIPOS</option>
                {listaSubtiposPatrimonio.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* DESPLEGABLE MODALIDADES */}
          <div
            id="dropdown-modalidades-container"
            style={{
              ...styles.dropdownContainer,
              opacity: tieneFechasSeleccionadas ? 1 : 0.5,
            }}
          >
            <button
              type="button"
              onClick={() =>
                tieneFechasSeleccionadas &&
                setDropdownModalidadesOpen((prev) => !prev)
              }
              disabled={!tieneFechasSeleccionadas}
              style={{
                ...styles.dropdownButton,
                cursor: tieneFechasSeleccionadas ? "pointer" : "not-allowed",
              }}
            >
              <span>
                {modalidadesSeleccionadas.length === 0
                  ? "Filtrar Modalidades"
                  : `Modalidades (${modalidadesSeleccionadas.length})`}
              </span>
              <Ionicons
                name={dropdownModalidadesOpen ? "chevron-up" : "chevron-down"}
                size={14}
                color="#334155"
              />
            </button>
            {dropdownModalidadesOpen && tieneFechasSeleccionadas && (
              <div style={styles.dropdownMenu}>
                <div style={styles.dropdownHeaderMenu}>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: "700",
                      color: "#024885",
                    }}
                  >
                    MODALIDADES
                  </span>
                  {modalidadesSeleccionadas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setModalidadesSeleccionadas([])}
                      style={styles.btnClearSelection}
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={busquedaModalidadFiltro}
                  onChange={(e) => setBusquedaModalidadFiltro(e.target.value)}
                  placeholder="Escribir modalidad..."
                  style={{
                    width: "100%",
                    padding: "5px 8px",
                    fontSize: "11px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    marginBottom: "6px",
                    boxSizing: "border-box",
                    outline: "none",
                  }}
                />
                <div style={styles.dropdownListScroll}>
                  {modalidadesFiltradasDropdown.length === 0 ? (
                    <span
                      style={{
                        fontSize: "10px",
                        color: "#94a3b8",
                        padding: "4px",
                      }}
                    >
                      Sin coincidencias
                    </span>
                  ) : (
                    modalidadesFiltradasDropdown.map((mod) => (
                      <label key={mod} style={styles.dropdownCheckboxItem}>
                        <input
                          type="checkbox"
                          checked={modalidadesSeleccionadas.includes(mod)}
                          onChange={() => toggleModalidadFiltro(mod)}
                        />
                        <span style={{ fontSize: "10px", fontWeight: "400" }}>
                          {mod}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* DESPLEGABLE ESTADOS */}
          <div
            id="dropdown-estados-container"
            style={{
              ...styles.dropdownContainer,
              opacity: tieneFechasSeleccionadas ? 1 : 0.5,
            }}
          >
            <button
              type="button"
              onClick={() =>
                tieneFechasSeleccionadas &&
                setDropdownEstadosOpen((prev) => !prev)
              }
              disabled={!tieneFechasSeleccionadas}
              style={{
                ...styles.dropdownButton,
                cursor: tieneFechasSeleccionadas ? "pointer" : "not-allowed",
              }}
            >
              <span>
                {estadosSeleccionados.length === 0
                  ? "Filtrar Estados"
                  : `Estados (${estadosSeleccionados.length})`}
              </span>
              <Ionicons
                name={dropdownEstadosOpen ? "chevron-up" : "chevron-down"}
                size={14}
                color="#334155"
              />
            </button>
            {dropdownEstadosOpen && tieneFechasSeleccionadas && (
              <div style={styles.dropdownMenu}>
                <div style={styles.dropdownHeaderMenu}>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: "700",
                      color: "#024885",
                    }}
                  >
                    ESTADOS
                  </span>
                  {estadosSeleccionados.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEstadosSeleccionados([])}
                      style={styles.btnClearSelection}
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div style={styles.dropdownListScroll}>
                  {listaEstadosDisponibles.map((est) => (
                    <label key={est} style={styles.dropdownCheckboxItem}>
                      <input
                        type="checkbox"
                        checked={estadosSeleccionados.includes(est)}
                        onChange={() => toggleEstadoFiltro(est)}
                      />
                      <span style={{ fontSize: "10px", fontWeight: "400" }}>
                        {est}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* BUSCADOR POR PALABRA */}
    <div
  style={{
    flex: "1 1 220px",
    minWidth: "200px",
    opacity: tieneFechasSeleccionadas ? 1 : 0.5,
  }}
>
  <label style={styles.filterLabel}>
    BUSCAR PALABRA (TODO EL DETALLE):
  </label>
  <div
    style={{
      position: "relative",
      display: "flex",
      alignItems: "center",
    }}
  >
    <input
      type="text"
      disabled={!tieneFechasSeleccionadas}
      value={busquedaPalabra}
      onChange={(e) => setBusquedaPalabra(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && tieneFechasSeleccionadas && !loading) {
          handleEjecutarBusqueda();
        }
      }}
      placeholder={
        tieneFechasSeleccionadas
          ? "DNI, placa, víctima, agresor, lugar, PNP, descripción..."
          : "Seleccione primero un rango de fechas..."
      }
      style={{
        width: "100%",
        padding: "6px 26px 6px 10px",
        borderRadius: "6px",
        border: "1px solid #cbd5e1",
        fontSize: "11px",
        color: "#1e293b",
        backgroundColor: tieneFechasSeleccionadas ? "#ffffff" : "#f1f5f9",
        cursor: tieneFechasSeleccionadas ? "text" : "not-allowed",
        outline: "none",
        boxSizing: "border-box",
      }}
    />
    {busquedaPalabra && tieneFechasSeleccionadas && (
      <button
        type="button"
        onClick={() => setBusquedaPalabra("")}
        style={{
          position: "absolute",
          right: "6px",
          background: "none",
          border: "none",
          color: "#94a3b8",
          cursor: "pointer",
          fontSize: "12px",
        }}
      >
        ✕
      </button>
    )}
  </div>
</div>
          {/* BOTONES BUSCAR Y LIMPIAR */}
          <div
            style={{
              display: "flex",
              gap: "8px",
              alignItems: "flex-end",
              marginTop: "auto",
            }}
          >
           <button
  type="button"
  onClick={handleEjecutarBusqueda}
  disabled={!puedeBuscar || loading}
  style={{
    ...styles.btnSearch,
    backgroundColor: puedeBuscar ? MJM_BLUE : "#94a3b8",
    cursor: puedeBuscar ? "pointer" : "not-allowed",
  }}
>
              <Ionicons name="search" size={14} color="white" />{" "}
              <span style={{ fontWeight: 600 }}>Buscar</span>
            </button>
            {cantidadFiltrosActivos > 0 && (
              <button
                type="button"
                onClick={handleLimpiarFiltros}
                style={styles.btnClearFilters}
              >
                <Ionicons name="reload" size={14} color="white" /> Limpiar ({cantidadFiltrosActivos})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TABLA PRINCIPAL ADAPTABLE */}
      <div style={styles.tableCard}>
        <div style={styles.tableScrollContainer}>
          <table
            style={{
              ...styles.table,
              tableLayout: "fixed",
              width: "100%",
              minWidth: "1050px",
              borderCollapse: "collapse",
            }}
          >
            <thead>
              <tr style={styles.thead}>
                {modoSeleccionExportar && (
                  <th
                    style={{
                      ...styles.th,
                      width: "3%",
                      textAlign: "center",
                      borderRight: "1px solid #cbd5e1",
                      padding: "10px 6px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={todosVisiblesMarcados}
                      onChange={toggleSeleccionarTodosVisibles}
                      title="Marcar / desmarcar todo en la tabla"
                      style={{ cursor: "pointer" }}
                    />
                  </th>
                )}
                <th
                  style={{
                    ...styles.th,
                    width: modoSeleccionExportar ? "4.5%" : "5%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  N°
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "11%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  FECHA REGISTRO
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "21%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  DATOS IMPORTANTES
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "16%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  MODALIDAD
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "7%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  FECHA OCURRENCIA
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "9%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  VÍCTIMA
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "9%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  AGRESOR
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "4.5%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  CONTRA. PTR.
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "4.5%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  ARREST. C.
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "6.5%",
                    textAlign: "center",
                    borderRight: "1px solid #cbd5e1",
                  }}
                >
                  ESTADO
                </th>
                <th style={{ ...styles.th, width: "4%", textAlign: "center" }}>
                  EDITAR
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={modoSeleccionExportar ? 12 : 11}
                    style={{ textAlign: "center", padding: "30px", color: "#64748b" }}
                  >
                    Cargando registros...
                  </td>
                </tr>
) : reportesCompletos.length === 0 ? (
  <tr>
    <td colSpan={modoSeleccionExportar ? 12 : 11}>No se encontraron registros.</td>
  </tr>
) : (
  reportesCompletos.map((item) => {
                  const idStr = String(item.id_ocurrencia);
                  const estaMarcado = idsSeleccionados.includes(idStr);
                  const fotosItem = extraerFotos(item);
                  const fechaRepObj = parseFechaPeru(item.fecha_reporte);
                  const fechaRepFormateada = fechaRepObj
                    ? `${fechaRepObj
                        .toLocaleDateString("es-PE", { weekday: "short" })
                        .replace(".", "")
                        .toLowerCase()} ${fechaRepObj.toLocaleDateString("es-PE")} - ${fechaRepObj.toLocaleTimeString("es-PE", {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      })}`
                    : item.fecha_reporte || item.fecha_evento || "S/F";

                  const fechaEvtFormateada = item.fecha_evento
                    ? formatearFechaDDMMYYYY(item.fecha_evento)
                    : "S/F";

                  return (
                    <tr
                      key={item.id_ocurrencia}
                      className="fila-ocurrencia"
                      style={{
                        ...styles.tr,
                        backgroundColor:
                          modoSeleccionExportar && estaMarcado
                            ? "#f0f9ff"
                            : "#ffffff",
                      }}
                      onClick={() => setDetalleSeleccionado(item)}
                    >
                      {modoSeleccionExportar && (
                        <td
                          style={{
                            ...styles.td,
                            textAlign: "center",
                            borderRight: "1px solid #e2e8f0",
                            padding: "10px 6px",
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={estaMarcado}
                            onChange={() => toggleSeleccionFila(idStr)}
                            style={{ cursor: "pointer" }}
                          />
                        </td>
                      )}

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            ...styles.txtB,
                            textAlign: "center",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={idStr}
                        >
                          #{item.id_ocurrencia}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          overflow: "hidden",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        <div style={styles.celdaTruncadaContainer}>
                          <div
                            style={{
                              ...styles.txtB,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              fontSize: "12px",
                            }}
                          >
                            {fechaRepFormateada}
                          </div>
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          verticalAlign: "middle",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                          }}
                        >
                          <div
                            style={{
                              ...styles.txtB,
                              display: "-webkit-box",
                              WebkitLineClamp: "3",
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                              fontSize: "11px",
                            }}
                            title={item.ocurrencia_descripcion || "---"}
                          >
                            {item.ocurrencia_descripcion || "---"}
                          </div>

                          {fotosItem.length > 0 && (
                            <span
                              style={{
                                color: "#024885",
                                fontWeight: 600,
                                fontSize: "11px",
                              }}
                            >
                              ({fotosItem.length} fotos adjuntas)
                            </span>
                          )}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          verticalAlign: "middle",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                            alignItems: "flex-start",
                          }}
                        >
                          <span
                            style={{
                              ...styles.badge,
                              backgroundColor: "#f1f5f9",
                              color: "#475569",
                              fontWeight: 600,
                              display: "-webkit-box",
                              WebkitLineClamp: "3",
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                              fontSize: "11px",
                              marginTop: 0,
                            }}
                            title={item.modalidad_nombre}
                          >
                            {item.modalidad_nombre || "---"}
                          </span>

                          {item.subtipo_patrimonio && (
                            <span
                              style={{
                                ...styles.badge,
                                backgroundColor: "#e0f2fe",
                                color: "#0369a1",
                                fontWeight: 600,
                                fontSize: "10px",
                                marginTop: 0,
                              }}
                              title={`Subtipo patrimonio: ${item.subtipo_patrimonio}`}
                            >
                              {item.subtipo_patrimonio}
                            </span>
                          )}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            ...styles.txtB,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            fontSize: "12px",
                          }}
                          title={fechaEvtFormateada}
                        >
                          {fechaEvtFormateada}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          overflow: "hidden",
                          backgroundColor: "#e8f5fd",
                          borderLeft: "3px solid #024885",
                        }}
                      >
                        <div style={{ overflow: "hidden" }}>
                          <div
                            style={{
                              ...styles.txtB,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              fontSize: "12px",
                            }}
                            title={item.nombre_victima || ""}
                          >
                            {item.victimas && item.victimas.length > 0 && (
                              <span
                                style={{
                                  color: "#dc2626",
                                  fontSize: "0.85em",
                                  fontWeight: 700,
                                  marginRight: "4px",
                                }}
                              >
                                ({item.victimas.length})
                              </span>
                            )}
                            {item.nombre_victima || ""}
                          </div>
                          <div
                            style={{
                              ...styles.txtS,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              fontSize: "11px",
                            }}
                          >
                            {item.edad_victima ? `Edad: ${item.edad_victima}` : ""}
                          </div>
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          overflow: "hidden",
                          backgroundColor: "#e8f5fd",
                        }}
                      >
                        <div style={{ overflow: "hidden" }}>
                          <div
                            style={{
                              ...styles.txtB,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              fontSize: "12px",
                            }}
                            title={item.nombre_agresor || ""}
                          >
                            {item.agresores && item.agresores.length > 0 && (
                              <span
                                style={{
                                  color: "#dc2626",
                                  fontSize: "0.85em",
                                  fontWeight: 700,
                                  marginRight: "4px",
                                }}
                              >
                                ({item.agresores.length})
                              </span>
                            )}
                            {item.nombre_agresor || ""}
                          </div>
                          <div
                            style={{
                              ...styles.txtS,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              fontSize: "11px",
                            }}
                          >
                            {item.edad_agresor ? `Edad: ${item.edad_agresor}` : ""}{" "}
                            {item.placa_agresor ? `Placa: ${item.placa_agresor}` : ""}
                          </div>
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          backgroundColor: "#e8f5fd",
                          borderLeft: "3px solid #024885",
                          overflow: "hidden",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            ...styles.txtB,
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            fontSize: "12px",
                          }}
                          title={item.patrimonio_real || "---"}
                        >
                          {item.patrimonio_real || "---"}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          backgroundColor: "#e8f5fd",
                          overflow: "hidden",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            ...styles.txtB,
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            fontSize: "12px",
                          }}
                          title={item.arresto_ciudadano || "---"}
                        >
                          {item.arresto_ciudadano || "---"}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          borderLeft: "3px solid #024885",
                          overflow: "hidden",
                          textAlign: "center",
                        }}
                      >
                        <span
                          style={{
                            ...styles.badge,
                            display: "inline-block",
                            maxWidth: "100%",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            backgroundColor: (() => {
                              const estado = String(item.estado || "").toUpperCase();
                              if (estado.includes("SIPCOP")) return "#024885";
                              if (estado.includes("VERIFICADO")) return "#16a34a";
                              if (estado.includes("ANULADO")) return "#dc2626";
                              return "#64748b";
                            })(),
                            color: "white",
                            fontWeight: 700,
                          }}
                          title={item.estado || "---"}
                        >
                          {item.estado || "---"}
                        </span>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          textAlign: "center",
                          overflow: "hidden",
                        }}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const tieneVictimasAgresores =
                              (item.victimas?.length || 0) > 0 ||
                              (item.agresores?.length || 0) > 0;
                            setRegistroEditar({
                              ...item,
                              victimas: (item.victimas || []).map((p: any) =>
                                normalizarPersonaParaEditar(p, true)
                              ),
                              agresores: (item.agresores || []).map((p: any) =>
                                normalizarPersonaParaEditar(p, false)
                              ),
                              fotos: fotosItem,
                              identificado:
                                item.identificado ||
                                (tieneVictimasAgresores ? "IDENTIFICADO" : "NO_IDENTIFICADO"),
                            });
                            fetchCamposIpcop(String(item.id_ocurrencia));
                          }}
                          style={{
                            background: "#f8fafc",
                            border: "1px solid #cbd5e1",
                            borderRadius: "6px",
                            cursor: "pointer",
                            padding: "5px 8px",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                          }}
                          title="Editar registro"
                        >
                          <Ionicons name="pencil" size={14} color="#024885" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* CONTADORES Y PAGINACIÓN */}
        <div style={styles.tableFooterPagination}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
              marginRight: "auto",
            }}
          >
            <span style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>
              Mostrar:
            </span>
            <select
              value={registrosPorPagina}
              onChange={(e) => {
                setRegistrosPorPagina(Number(e.target.value));
                setPaginaActual(1);
              }}
              style={styles.selectRows}
            >
              <option value={10}>10 registros</option>
              <option value={25}>25 registros</option>
              <option value={50}>50 registros</option>
              <option value={100}>100 registros</option>
            </select>

            <span style={{ fontSize: "12px", color: "#024885", marginLeft: "6px" }}>
              Total encontrados: <strong>{totalRegistrosBD}</strong>
            {busquedaPalabra.trim() && (
  <span style={{ fontSize: "11px", color: "#0369a1", marginLeft: "6px" }}>
    (Filtro de palabra activo: <strong>"{busquedaPalabra}"</strong>)
  </span>
)}
            </span>

            <div
              style={{
                display: "flex",
                gap: "6px",
                flexWrap: "wrap",
                marginLeft: "6px",
              }}
            >
              {Object.entries(conteosPorEstado).map(([estado, cantidad]) => {
                const isPendiente = estado === "PENDIENTE";
                return (
                  <span
                    key={estado}
                    style={{
                      fontSize: "11px",
                      backgroundColor: isPendiente ? "#64748b" : "#024885",
                      color: "#ffffff",
                      padding: "2px 8px",
                      borderRadius: "4px",
                      fontWeight: 600,
                    }}
                  >
                    {estado}: {cantidad}
                  </span>
                );
              })}
            </div>
          </div>

          <div style={styles.paginationFlex}>
            <button
              type="button"
              disabled={paginaActual === 1}
              onClick={() => setPaginaActual((p) => Math.max(p - 1, 1))}
              style={styles.btnPageNew}
            >
              <Ionicons
                name="chevron-back"
                size={15}
                color={paginaActual === 1 ? "#cbd5e1" : "#334155"}
              />
            </button>
            <span style={styles.pageInfoWrapper}>
              Página <strong>{paginaActual}</strong> de <strong>{totalPaginas}</strong>
            </span>
            <button
              type="button"
              disabled={paginaActual >= totalPaginas}
              onClick={() => setPaginaActual((p) => Math.min(p + 1, totalPaginas))}
              style={styles.btnPageNew}
            >
              <Ionicons
                name="chevron-forward"
                size={15}
                color={paginaActual >= totalPaginas ? "#cbd5e1" : "#334155"}
              />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL DETALLE */}
      {detalleSeleccionado && (
        <div style={styles.overlay} onClick={() => setDetalleSeleccionado(null)}>
          <div style={styles.modalDetail} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3
                style={{
                  margin: 0,
                  color: "#024885",
                  fontWeight: 700,
                  fontSize: "16px",
                }}
              >
                N° de Ocurrencia:{" "}
                {detalleSeleccionado.codigo_seguimiento
                  ? `${detalleSeleccionado.codigo_seguimiento}-GSC-SGS`
                  : "---"}
              </h3>
              <button
                type="button"
                onClick={() => setDetalleSeleccionado(null)}
                style={styles.btnClose}
              >
                ✕
              </button>
            </div>

            <div style={styles.modalBodyScrollable}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                  gap: "12px",
                }}
              >
                {/* 1. DATOS GENERALES */}
                <div
                  style={{
                    gridColumn: "1 / -1",
                    marginTop: "4px",
                    padding: "12px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  >
                    {detalleSeleccionado.modalidad_nombre || "---"}
                  </strong>
                  {detalleSeleccionado.subtipo_patrimonio && (
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Subtipo Patr.:</span>
                      <span style={{ ...styles.infoValue, color: "#0369a1", fontWeight: 600 }}>
                        {detalleSeleccionado.subtipo_patrimonio}
                      </span>
                    </div>
                  )}
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>DNI Personal:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.persona_nombre_completo || "---"} -{" "}
                      {detalleSeleccionado.persona_dni || "---"}
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Origen Alerta:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.origen_descripcion || "---"} ({" "}
                      {detalleSeleccionado.tipo_patrullaje_nombre || "---"})
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Modalidad:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.mod_patrullaje_nombre || "---"}
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Unidad / Placa:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.placa_con_tipo ||
                        detalleSeleccionado.vehiculo_placa ||
                        "---"}
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Personal PNP:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.pnp_nombre_completo ||
                        detalleSeleccionado.pnp_datos ||
                        "---"}
                    </span>
                  </div>
                </div>

                {/* 2. UBICACIÓN Y TEMPORALIDAD */}
                <div
                  style={{
                    padding: "12px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  >
                    Ubicación y temporalidad:
                  </strong>

                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Fecha Evento:</span>
                    <span style={styles.infoValue}>
                      {(() => {
                        const d = parseFechaPeru(detalleSeleccionado.fecha_evento);
                        return d
                          ? d.toLocaleDateString("es-ES", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            })
                          : detalleSeleccionado.fecha_evento || "S/F";
                      })()}
                    </span>
                  </div>

                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Horas (Alert / Lleg / Repl):</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.hora_alerta
                        ? String(detalleSeleccionado.hora_alerta).substring(0, 5)
                        : "S/H"}{" "}
                      /{" "}
                      {detalleSeleccionado.hora_llegada
                        ? String(detalleSeleccionado.hora_llegada).substring(0, 5)
                        : "S/H"}{" "}
                      /{" "}
                      {detalleSeleccionado.hora_repliegue
                        ? String(detalleSeleccionado.hora_repliegue).substring(0, 5)
                        : "S/H"}
                    </span>
                  </div>

                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Ubicación / Lugar:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.nombre_lugar || "---"}
                      <span style={{ color: "#64748b", fontSize: "12px" }}>
                        {" "}
                        (Ref: {detalleSeleccionado.referencia || "Sin referencia"})
                      </span>
                    </span>
                  </div>
                </div>

                {/* 3. SIPCOP */}
                <div
                  style={{
                    padding: "12px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  >
                    Sipcop:
                  </strong>

                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Resultado:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.resultado_des || "---"}
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Consecuencia:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.consecuencia_des || "---"}
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Lugar:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.lugar_des || "---"}
                    </span>
                  </div>
                  <div style={styles.infoRowGrid}>
                    <span style={styles.infoLabel}>Medio:</span>
                    <span style={styles.infoValue}>
                      {detalleSeleccionado.medio_des || "---"}
                    </span>
                  </div>
                </div>

                {/* 4. CONTACTO Y DERIVACIÓN */}
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "12px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  >
                    Contacto y Derivación:
                  </strong>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: "12px",
                    }}
                  >
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Contribuyente:</span>
                      <span style={styles.infoValue}>
                        {detalleSeleccionado.nombre_informante || "---"} -{" "}
                        {detalleSeleccionado.numero_telefono || "---"}
                      </span>
                    </div>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Derivado:</span>
                      <span style={styles.infoValue}>
                        {(() => {
                          const rawEntidades =
                            detalleSeleccionado.entidades ??
                            detalleSeleccionado.entidades_json;

                          let listaEntidades: any[] = [];
                          if (Array.isArray(rawEntidades)) {
                            listaEntidades = rawEntidades;
                          } else if (typeof rawEntidades === "string" && rawEntidades.trim()) {
                            try {
                              const parsed = JSON.parse(rawEntidades);
                              if (Array.isArray(parsed)) listaEntidades = parsed;
                            } catch {
                              listaEntidades = rawEntidades
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean);
                            }
                          }

                          const nombres = listaEntidades
                            .map((e) =>
                              typeof e === "string"
                                ? e
                                : e?.nombre_entidad || e?.label || ""
                            )
                            .filter(Boolean);

                          if (nombres.length > 0) {
                            return (
                              <ol style={{ margin: 0, paddingLeft: "20px" }}>
                                {nombres.map((entidad, index) => (
                                  <li key={index}>{entidad}</li>
                                ))}
                              </ol>
                            );
                          }

                          return (
                            <span>
                              {detalleSeleccionado.unidad_encargada || "SERENAZGO"}
                            </span>
                          );
                        })()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 5. VÍCTIMAS Y AGRESORES */}
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "16px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "12px",
                    }}
                  >
                    Información de Involucrados:
                  </strong>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: "14px",
                    }}
                  >
                    <div
                      style={{
                        backgroundColor: "#ffffff",
                        padding: "12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          color: "#024885",
                          fontSize: "12px",
                          marginBottom: "10px",
                          borderBottom: "2px solid #f1f5f9",
                          paddingBottom: "6px",
                        }}
                      >
                        VÍCTIMA(S)
                      </strong>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          fontSize: "12px",
                        }}
                      >
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Nombres:
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.victimas_nombres ||
                              detalleSeleccionado.nombre_victima ||
                              "---"}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Edad(es):
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.victimas_edades ||
                              detalleSeleccionado.edad_victima ||
                              "---"}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Placa(s):
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.victimas_placas ||
                              detalleSeleccionado.placa_victima ||
                              "---"}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Relación c/ Agresor:
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.victimas_relacion || "---"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        backgroundColor: "#ffffff",
                        padding: "12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          color: "#024885",
                          fontSize: "12px",
                          marginBottom: "10px",
                          borderBottom: "2px solid #f1f5f9",
                          paddingBottom: "6px",
                        }}
                      >
                        AGRESOR(ES)
                      </strong>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          fontSize: "12px",
                        }}
                      >
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Nombres:
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.agresores_nombres ||
                              detalleSeleccionado.nombre_agresor ||
                              "---"}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Edad(es):
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.agresores_edades ||
                              detalleSeleccionado.edad_agresor ||
                              "---"}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: "#64748b", display: "block", fontWeight: 600 }}>
                            Placa(s):
                          </span>
                          <span
                            style={{
                              color: "#1e293b",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #e2e8f0",
                              display: "block",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {detalleSeleccionado.agresores_placas ||
                              detalleSeleccionado.placa_agresor ||
                              "---"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 6. DATOS IMPORTANTES */}
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "12px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  >
                    Datos Importantes:
                  </strong>
                  <span style={styles.infoValue}>
                    {detalleSeleccionado.ocurrencia_descripcion ||
                      "Sin descripción detallada."}
                  </span>
                </div>

                {/* 7. ADJUNTOS */}
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "16px",
                    backgroundColor: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "12px",
                  }}
                >
                  <strong
                    style={{
                      color: "#024885",
                      fontSize: "13px",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  >
                    Adjuntos
                  </strong>

                  {(() => {
                    const fotosArray = extraerFotos(detalleSeleccionado);
                    if (fotosArray.length === 0) {
                      return (
                        <span
                          style={{
                            fontSize: "12px",
                            color: "#94a3b8",
                            fontStyle: "italic",
                          }}
                        >
                          No hay archivos adjuntos registrados para esta ocurrencia.
                        </span>
                      );
                    }

                    return (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                        {fotosArray.map((urlFoto, idx) => (
                          <div
                            key={idx}
                            style={{ position: "relative", display: "inline-block" }}
                          >
                            <a
                              href={urlFoto}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "8px 14px",
                                backgroundColor: "#f8fafc",
                                border: "1px solid #cbd5e1",
                                borderRadius: "8px",
                                color: "#024885",
                                fontSize: "12px",
                                fontWeight: 600,
                                textDecoration: "none",
                                cursor: "pointer",
                              }}
                              className="link-evidencia-foto"
                            >
                              <Ionicons
                                name="camera-outline"
                                size={14}
                                color="#024885"
                              />
                              <span>Ver Foto {idx + 1}</span>
                              <Ionicons
                                name="open-outline"
                                size={12}
                                color="#64748b"
                              />
                            </a>

                            <div
                              className="tooltip-miniatura"
                              style={{
                                display: "none",
                                position: "absolute",
                                bottom: "115%",
                                left: "50%",
                                transform: "translateX(-50%)",
                                padding: "6px",
                                background: "#ffffff",
                                border: "1px solid #cbd5e1",
                                borderRadius: "10px",
                                boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.2)",
                                zIndex: 100,
                                width: "140px",
                                height: "140px",
                              }}
                            >
                              <img
                                src={urlFoto}
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "cover",
                                  borderRadius: "6px",
                                }}
                                alt={`Preview ${idx + 1}`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDICIÓN (TIPIFICAR) */}
      {registroEditar && (
        <div
          className="modal-editar-overlay"
          style={styles.modalEditarOverlay}
          onClick={() => {
            if (!saving) setRegistroEditar(null);
          }}
        >
          <div
            className="modal-editar-box"
            style={styles.modalEditarBox}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={styles.modalEditarHeader}>
              <span>TIPIFICAR REGISTRO DE OCURRENCIA</span>
              <button
                type="button"
                onClick={() => {
                  if (!saving) setRegistroEditar(null);
                }}
                style={styles.modalEditarCloseBtn}
              >
                ✕
              </button>
            </div>

            <div className="modal-editar-body" style={styles.modalEditarBodyScroll}>
              <div className="modal-editar-grid" style={styles.modalEditarGrid}>
                {/* 1. DATOS IMPORTANTES + FOTOS */}
                <div style={styles.modalEditarColumna}>
                  <strong style={styles.modalEditarColTitleLeft}>
                    1. DATOS IMPORTANTES
                  </strong>

                  <div style={{ minWidth: 0 }}>
                    <label style={styles.modalEditarFieldLabel}>
                      DESCRIPCIÓN DE LA OCURRENCIA
                    </label>
                    <textarea
                      readOnly
                      style={styles.modalEditarTextareaDesc}
                      value={registroEditar.ocurrencia_descripcion ?? ""}
                    />
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <label style={styles.modalEditarFieldLabel}>DIRECCIÓN</label>
                    <input
                      type="text"
                      disabled
                      style={styles.modalEditarInputDisabled}
                      value={registroEditar?.nombre_lugar ?? ""}
                    />
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <label style={styles.modalEditarFieldLabel}>REFERENCIA</label>
                    <textarea
                      disabled
                      style={styles.modalEditarTextareaRef}
                      value={registroEditar?.referencia ?? ""}
                    />
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <label
                      style={{
                        ...styles.modalEditarFieldLabel,
                        display: "block",
                        marginBottom: "6px",
                      }}
                    >
                      FOTOS ADJUNTAS
                    </label>
                    {(() => {
                      const fotosArray = extraerFotos(registroEditar);
                      if (fotosArray.length === 0) {
                        return (
                          <span
                            style={{
                              fontSize: "11px",
                              color: "#94a3b8",
                              fontStyle: "italic",
                            }}
                          >
                            Sin fotos adjuntas
                          </span>
                        );
                      }
                      return (
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                            gap: "8px",
                          }}
                        >
                          {fotosArray.map((urlFoto, index) => (
                            <div
                              key={index}
                              style={{
                                position: "relative",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                padding: "8px",
                                backgroundColor: "#f8fafc",
                                border: "1px solid #cbd5e1",
                                borderRadius: "6px",
                                minWidth: 0,
                              }}
                            >
                              <a
                                href={urlFoto}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  fontSize: "10px",
                                  fontWeight: 600,
                                  color: "#024885",
                                  textDecoration: "none",
                                  cursor: "pointer",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                                className="link-evidencia-edicion"
                              >
                                Ver Foto N° {index + 1}
                              </a>

                              <div
                                className="tooltip-miniatura-edicion"
                                style={{
                                  display: "none",
                                  position: "absolute",
                                  bottom: "115%",
                                  left: "50%",
                                  transform: "translateX(-50%)",
                                  padding: "4px",
                                  background: "#fff",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: "6px",
                                  boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
                                  zIndex: 100,
                                  width: "90px",
                                  height: "90px",
                                }}
                              >
                                <img
                                  src={urlFoto}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    objectFit: "cover",
                                    borderRadius: "4px",
                                  }}
                                  alt={`Preview ${index + 1}`}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* 2. MODALIDAD Y CAMPOS SIPCOP */}
                <div style={{ ...styles.modalEditarColumna, position: "relative", zIndex: 20 }}>
                  <strong style={styles.modalEditarColTitleCenter}>
                    2. MODALIDAD
                  </strong>

                  <div style={{ width: "100%", minWidth: 0 }}>
                    <div
                      style={{ position: "relative", zIndex: 99999, width: "100%" }}
                      onTouchStart={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <Dropdown
                        containerStyle={dropdownStyles.dropdownContainer}
                        itemTextStyle={dropdownStyles.itemText}
                        itemContainerStyle={dropdownStyles.itemContainer}
                        selectedTextProps={{ numberOfLines: 1 }}
                        selectedTextStyle={dropdownStyles.selectedText}
                        style={[
                          dropdownStyles.dropdown,
                          {
                            borderColor: registroEditar?.id_modalidad
                              ? "#024885"
                              : "#cbd5e1",
                            borderWidth: registroEditar?.id_modalidad ? 1.5 : 1,
                          },
                        ]}
                        data={listaUbicaciones}
                        value={registroEditar?.id_modalidad ?? ""}
                        labelField="label"
                        valueField="value"
                        placeholder="SELECCIONE UNA MODALIDAD..."
                        placeholderStyle={{ color: "#666", fontSize: 12 }}
                        search
                        searchPlaceholder="Buscar modalidad..."
                        maxHeight={160}
                        searchQuery={filtroModalidadOptimizado}
                        onChange={(item) => {
                          const selectedId = item.value ?? item.id;
                          const selectedLabel = String(
                            item.label ?? item.nombre ?? ""
                          ).toUpperCase();
                          setRegistroEditar((prev: any) =>
                            prev
                              ? {
                                  ...prev,
                                  id_modalidad: selectedId,
                                  modalidad_nombre: selectedLabel,
                                }
                              : null
                          );
                        }}
                        activeColor="#E3F2FD"
                        flatListProps={{
                          nestedScrollEnabled: true,
                          keyboardShouldPersistTaps: "handled",
                          initialNumToRender: 15,
                          maxToRenderPerBatch: 15,
                          windowSize: 5,
                          style: { maxHeight: 140 },
                        }}
                        inputSearchStyle={dropdownStyles.inputSearch}
                        showsVerticalScrollIndicator={false}
                        autoScroll={false}
                      />
                    </div>
                  </div>

                  <strong style={styles.modalEditarColTitleCenter}>
                    3. CAMPOS SIPCOP
                  </strong>

                  {/* RESULTADO */}
                  <div style={{ width: "100%", minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>RESULTADO:</label>
                    <div style={styles.mosaicGrid2}>
                      {listaResultados.map((item: any) => {
                        const val = item.value ?? item.id ?? item;
                        const label = String(
                          item.label ?? item.nombre ?? item
                        ).toUpperCase();
                        const seleccionado =
                          (registroEditar?.id_resultado !== undefined &&
                            registroEditar?.id_resultado !== null &&
                            String(registroEditar.id_resultado).trim() ===
                              String(val).trim()) ||
                          (registroEditar?.resultado_des &&
                            String(registroEditar.resultado_des)
                              .trim()
                              .toUpperCase() === label);

                        return (
                          <div
                            key={val}
                            onClick={() =>
                              setRegistroEditar((prev: any) =>
                                prev
                                  ? {
                                      ...prev,
                                      id_resultado: val,
                                      resultado_des: label,
                                    }
                                  : null
                              )
                            }
                            style={styles.mosaicBtn(seleccionado)}
                            title={label}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* CONSECUENCIA */}
                  <div style={{ width: "100%", minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>CONSECUENCIA:</label>
                    <div style={styles.mosaicGrid2}>
                      {listaConsecuencias.map((item: any) => {
                        const val = item.value ?? item.id ?? item;
                        const label = String(
                          item.label ?? item.nombre ?? item
                        ).toUpperCase();
                        const idActual = registroEditar?.id_consecuencia;
                        const descActual = String(
                          registroEditar?.consecuencia_des ?? ""
                        )
                          .trim()
                          .toUpperCase();
                        const seleccionado =
                          (idActual !== undefined &&
                            idActual !== null &&
                            String(idActual).trim() === String(val).trim()) ||
                          (descActual !== "" && descActual === label);

                        return (
                          <div
                            key={val}
                            onClick={() =>
                              setRegistroEditar((prev: any) =>
                                prev
                                  ? {
                                      ...prev,
                                      id_consecuencia: val,
                                      consecuencia_des: label,
                                    }
                                  : null
                              )
                            }
                            style={styles.mosaicBtn(seleccionado)}
                            title={label}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* LUGAR */}
                  <div style={{ width: "100%", minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>LUGAR:</label>
                    <div style={styles.mosaicGrid2}>
                      {listaUbisipcop.map((item: any) => {
                        const val = item.value ?? item.id ?? item;
                        const label = String(
                          item.label ?? item.nombre ?? item
                        ).toUpperCase();
                        const idActual = registroEditar?.id_lugarsip;
                        const descActual = String(
                          registroEditar?.lugar_des ?? ""
                        )
                          .trim()
                          .toUpperCase();
                        const seleccionado =
                          (idActual !== undefined &&
                            idActual !== null &&
                            String(idActual).trim() === String(val).trim()) ||
                          (descActual !== "" && descActual === label);

                        return (
                          <div
                            key={val}
                            onClick={() =>
                              setRegistroEditar((prev: any) =>
                                prev
                                  ? {
                                      ...prev,
                                      id_lugarsip: val,
                                      lugar_des: label,
                                    }
                                  : null
                              )
                            }
                            style={styles.mosaicBtn(seleccionado)}
                            title={label}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* MEDIO */}
                  <div style={{ width: "100%", minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>MEDIO:</label>
                    <div style={styles.modalEditarMedioGrid}>
                      {listaMedios.map((item: any) => {
                        const val = item.value ?? item.id ?? item;
                        const label = String(
                          item.label ?? item.nombre ?? item
                        ).toUpperCase();
                        const idActual = registroEditar?.id_medio;
                        const descActual = String(
                          registroEditar?.medio_des ?? ""
                        )
                          .trim()
                          .toUpperCase();
                        const seleccionado =
                          (idActual !== undefined &&
                            idActual !== null &&
                            String(idActual).trim() === String(val).trim()) ||
                          (descActual !== "" && descActual === label);

                        return (
                          <div
                            key={val}
                            onClick={() =>
                              setRegistroEditar((prev: any) =>
                                prev
                                  ? {
                                      ...prev,
                                      id_medio: val,
                                      medio_des: label,
                                    }
                                  : null
                              )
                            }
                            style={styles.mosaicBtn(seleccionado)}
                            title={label}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 3. INVOLUCRADOS */}
                <div style={styles.modalEditarColumna}>
                  <strong style={styles.modalEditarColTitleLeft}>
                    4. INVOLUCRADOS
                  </strong>

                  <div style={{ minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>¿IDENTIFICADO?</label>
                    <div style={styles.mosaicGrid2}>
                      {[
                        { id: "IDENTIFICADO", label: "IDENTIFICADO" },
                        { id: "NO_IDENTIFICADO", label: "NO IDENTIFICADO" },
                      ].map((item) => {
                        const tieneRegistros =
                          (registroEditar?.victimas?.length || 0) > 0 ||
                          (registroEditar?.agresores?.length || 0) > 0;

                        const estadoBruto = String(
                          registroEditar?.identificado || ""
                        ).trim().toUpperCase();

                        const esIdentificadoReal =
                          tieneRegistros ||
                          estadoBruto === "IDENTIFICADO" ||
                          estadoBruto === "1" ||
                          estadoBruto === "TRUE";

                        const seleccionado =
                          (esIdentificadoReal ? "IDENTIFICADO" : "NO_IDENTIFICADO") === item.id;

                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (tieneRegistros && item.id === "NO_IDENTIFICADO") return;

                              setRegistroEditar((prev: any) => ({
                                ...(prev || {}),
                                identificado: item.id,
                                ...(item.id === "NO_IDENTIFICADO" && {
                                  victimas: [],
                                  agresores: [],
                                }),
                              }));
                            }}
                            style={{
                              ...styles.mosaicBtn(seleccionado),
                              cursor:
                                tieneRegistros && item.id === "NO_IDENTIFICADO"
                                  ? "not-allowed"
                                  : "pointer",
                              opacity:
                                tieneRegistros && item.id === "NO_IDENTIFICADO" ? 0.6 : 1,
                            }}
                          >
                            {item.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {(() => {
                    const tieneRegistros =
                      (registroEditar?.victimas?.length || 0) > 0 ||
                      (registroEditar?.agresores?.length || 0) > 0;

                    const estadoBruto = String(
                      registroEditar?.identificado || ""
                    ).trim().toUpperCase();

                    const mostrarSeccion =
                      tieneRegistros ||
                      estadoBruto === "IDENTIFICADO" ||
                      estadoBruto === "1" ||
                      estadoBruto === "TRUE";

                    if (!mostrarSeccion) return null;

                    const actualizarPersona = (
                      tipo: "victimas" | "agresores",
                      index: number,
                      campo: string,
                      valor: any
                    ) => {
                      setRegistroEditar((prev: any) => {
                        const nuevas = [...(prev?.[tipo] || [])];
                        nuevas[index] = {
                          ...nuevas[index],
                          [campo]: valor,
                        };
                        return {
                          ...prev,
                          identificado: "IDENTIFICADO",
                          [tipo]: nuevas,
                        };
                      });
                    };

                    const agregarPersona = (tipo: "victimas" | "agresores") => {
                      setRegistroEditar((prev: any) => ({
                        ...prev,
                        identificado: "IDENTIFICADO",
                        [tipo]: [
                          ...(prev?.[tipo] || []),
                          tipo === "victimas"
                            ? {
                                sexo: "",
                                nombre_victima: "",
                                dni: "",
                                tipo_edad: "",
                                edad: "",
                                placa_victima: "",
                                id_relacion_v: 2,
                              }
                            : {
                                sexo: "",
                                nombre_agresor: "",
                                dni: "",
                                tipo_edad: "",
                                edad: "",
                                placa_agresor: "",
                              },
                        ],
                      }));
                    };

                    const eliminarPersona = (
                      tipo: "victimas" | "agresores",
                      index: number
                    ) => {
                      setRegistroEditar((prev: any) => ({
                        ...prev,
                        [tipo]: (prev?.[tipo] || []).filter(
                          (_: any, i: number) => i !== index
                        ),
                      }));
                    };

                    const renderPersonas = (
                      tipo: "victimas" | "agresores",
                      titulo: string
                    ) => {
                      const personas = registroEditar?.[tipo] || [];
                      const esVictima = tipo === "victimas";

                      return (
                        <div
                          style={{
                            borderTop: "2px solid #e2e8f0",
                            paddingTop: "10px",
                            marginTop: "12px",
                            minWidth: 0,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              marginBottom: "8px",
                            }}
                          >
                            <label style={styles.modalEditarFieldLabel}>
                              {titulo} ({personas.length}/5)
                            </label>

                            {personas.length < 5 && (
                              <button
                                type="button"
                                onClick={() => agregarPersona(tipo)}
                                style={styles.btnAddSmall}
                              >
                                ➕ Agregar {esVictima ? "Víctima" : "Agresor"}
                              </button>
                            )}
                          </div>

                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                            }}
                          >
                            {personas.map((persona: any, index: number) => {
                              const campoNombre = esVictima
                                ? "nombre_victima"
                                : "nombre_agresor";

                              const campoPlaca = esVictima
                                ? "placa_victima"
                                : "placa_agresor";

                              const nombre = String(
                                persona?.[campoNombre] ??
                                  persona?.nombre ??
                                  persona?.nombres ??
                                  ""
                              );

                              const placa = String(
                                persona?.[campoPlaca] ?? persona?.placa ?? ""
                              );

                              return (
                                <div
                                  key={`${tipo}-${index}`}
                                  style={styles.involucradoCard}
                                >
                                  {/* FILA 1: SEXO + NOMBRES + ELIMINAR */}
                                  <div
                                    style={{
                                      display: "flex",
                                      gap: "6px",
                                      alignItems: "center",
                                      minWidth: 0,
                                    }}
                                  >
                                    <div style={styles.miniMosaicGroup}>
                                      {(["M", "F"] as const).map((sx) => {
                                        const activo = persona.sexo === sx;
                                        return (
                                          <button
                                            key={sx}
                                            type="button"
                                            onClick={() =>
                                              actualizarPersona(
                                                tipo,
                                                index,
                                                "sexo",
                                                activo ? "" : sx
                                              )
                                            }
                                            style={{
                                              minWidth: "34px",
                                              height: "28px",
                                              padding: "4px 9px",
                                              borderRadius: "6px",
                                              border: activo
                                                ? "1px solid #024885"
                                                : "1px solid #cbd5e1",
                                              backgroundColor: activo ? "#024885" : "#ffffff",
                                              color: activo ? "#ffffff" : "#334155",
                                              fontSize: "11px",
                                              fontWeight: 700,
                                              cursor: "pointer",
                                              boxShadow: activo
                                                ? "0 0 0 2px rgba(2,72,133,0.14)"
                                                : "none",
                                            }}
                                          >
                                            <span
                                              style={{
                                                color: activo ? "#ffffff" : "#334155",
                                                fontWeight: 700,
                                              }}
                                            >
                                              {sx}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <input
                                      type="text"
                                      placeholder="APELLIDOS Y NOMBRES"
                                      maxLength={80}
                                      style={styles.inputMini(2)}
                                      value={nombre}
                                      onChange={(e) =>
                                        actualizarPersona(
                                          tipo,
                                          index,
                                          campoNombre,
                                          e.target.value.toUpperCase()
                                        )
                                      }
                                    />

                                    <button
                                      type="button"
                                      title={`Eliminar ${esVictima ? "víctima" : "agresor"}`}
                                      onClick={() => eliminarPersona(tipo, index)}
                                      style={styles.btnDeleteMini}
                                    >
                                      ✕
                                    </button>
                                  </div>

                                  {/* FILA 2: DNI + TIPO EDAD + EDAD + PLACA */}
                                  <div
                                    style={{
                                      display: "flex",
                                      gap: "6px",
                                      alignItems: "center",
                                      marginTop: "6px",
                                      minWidth: 0,
                                    }}
                                  >
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="DNI"
                                      maxLength={12}
                                      style={styles.inputMini(1.2)}
                                      value={persona.dni ?? ""}
                                      onChange={(e) =>
                                        actualizarPersona(
                                          tipo,
                                          index,
                                          "dni",
                                          e.target.value.replace(/\D/g, "")
                                        )
                                      }
                                    />

                                    <div style={styles.miniMosaicGroup}>
                                      {(["MAY", "MEN"] as const).map((te) => {
                                        const activo = persona.tipo_edad === te;
                                        return (
                                          <button
                                            key={te}
                                            type="button"
                                            onClick={() =>
                                              actualizarPersona(
                                                tipo,
                                                index,
                                                "tipo_edad",
                                                activo ? "" : te
                                              )
                                            }
                                            style={{
                                              minWidth: "34px",
                                              height: "28px",
                                              padding: "4px 9px",
                                              borderRadius: "6px",
                                              border: activo
                                                ? "1px solid #024885"
                                                : "1px solid #cbd5e1",
                                              backgroundColor: activo ? "#024885" : "#ffffff",
                                              color: activo ? "#ffffff" : "#334155",
                                              fontSize: "11px",
                                              fontWeight: 700,
                                              cursor: "pointer",
                                              boxShadow: activo
                                                ? "0 0 0 2px rgba(2,72,133,0.14)"
                                                : "none",
                                            }}
                                          >
                                            <span
                                              style={{
                                                color: activo ? "#ffffff" : "#334155",
                                                fontWeight: 700,
                                              }}
                                            >
                                              {te}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="EDAD"
                                      maxLength={3}
                                      style={{
                                        ...styles.inputEdad,
                                        textAlign: "center",
                                      }}
                                      value={persona.edad ?? ""}
                                      onChange={(e) =>
                                        actualizarPersona(
                                          tipo,
                                          index,
                                          "edad",
                                          e.target.value.replace(/\D/g, "").slice(0, 3)
                                        )
                                      }
                                    />

                                    <input
                                      type="text"
                                      placeholder="PLACA"
                                      maxLength={10}
                                      style={styles.inputMini(1)}
                                      value={placa}
                                      onChange={(e) =>
                                        actualizarPersona(
                                          tipo,
                                          index,
                                          campoPlaca,
                                          e.target.value.toUpperCase()
                                        )
                                      }
                                    />
                                  </div>

                                  {/* RELACIÓN: SOLO VÍCTIMAS */}
                                  {esVictima && (
                                    <div style={{ marginTop: "6px" }}>
                                      <span style={styles.modalEditarRelLabel}>
                                        RELACIÓN CON EL AGRESOR:
                                      </span>

                                      <select
                                        style={styles.modalEditarRelSelect}
                                        value={
                                          persona.id_relacion_v ??
                                          persona.relacion ??
                                          2
                                        }
                                        onChange={(e) =>
                                          actualizarPersona(
                                            tipo,
                                            index,
                                            "id_relacion_v",
                                            e.target.value
                                          )
                                        }
                                      >
                                        {listaRelaciones.map(
                                          (itemRel: any, idxRel: number) => {
                                            const valRel =
                                              itemRel.value ??
                                              itemRel.id ??
                                              itemRel;
                                            const labelRel = String(
                                              itemRel.label ??
                                                itemRel.nombre ??
                                                itemRel
                                            ).toUpperCase();
                                            return (
                                              <option
                                                key={`rel-vic-${valRel}-${idxRel}`}
                                                value={valRel}
                                              >
                                                {labelRel}
                                              </option>
                                            );
                                          }
                                        )}
                                      </select>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    };

                    return (
                      <>
                        {renderPersonas("victimas", "VÍCTIMA(S)")}
                        {renderPersonas("agresores", "AGRESOR(ES)")}
                      </>
                    );
                  })()}
                </div>

                {/* 4. RESULTADO FINAL Y ESTADO */}
                <div style={styles.modalEditarColumna}>
                  <strong style={styles.modalEditarColTitleLeft}>
                    5. CLASIFICACIÓN Y CIERRE
                  </strong>

                  {/* CONTRA EL PATRIMONIO */}
                  <div style={{ minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>CONTRA EL PATRIMONIO</label>
                    <div style={styles.mosaicGrid2}>
                      {listaPatrimonio.map((item) => {
                        const label = item.nombre.toUpperCase();
                        const valorActual = String(
                          registroEditar?.patrimonio_real ?? ""
                        )
                          .trim()
                          .toUpperCase();
                        const seleccionado =
                          valorActual === label || valorActual === String(item.id);
                        return (
                          <div
                            key={item.id}
                            onClick={() =>
                              setRegistroEditar((prev: any) => ({
                                ...(prev || {}),
                                patrimonio_real: label,
                              }))
                            }
                            style={styles.mosaicBtn(seleccionado)}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ARRESTO */}
                  <div style={{ minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>ARRESTO</label>
                    <div style={styles.mosaicGrid2}>
                      {listaArrestos.map((item) => {
                        const label = item.nombre.toUpperCase();
                        const valorActual = String(
                          registroEditar?.arresto_ciudadano ?? ""
                        )
                          .trim()
                          .toUpperCase();
                        const seleccionado = valorActual === label;
                        return (
                          <div
                            key={item.id}
                            onClick={() =>
                              setRegistroEditar((prev: any) => ({
                                ...(prev || {}),
                                arresto_ciudadano: label,
                              }))
                            }
                            style={styles.mosaicBtn(seleccionado)}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ESTADO */}
                  <div style={{ minWidth: 0 }}>
                    <label style={styles.subFieldLabel}>ESTADO</label>
                    <div style={styles.mosaicGrid2}>
                      {listaEstados.map((item) => {
                        const label = item.nombre.toUpperCase();
                        const valorActual = String(registroEditar?.estado ?? "")
                          .trim()
                          .toUpperCase();
                        const seleccionado =
                          valorActual === label || valorActual === String(item.id);
                        return (
                          <div
                            key={item.id}
                            onClick={() =>
                              setRegistroEditar((prev: any) => ({
                                ...(prev || {}),
                                estado: label,
                              }))
                            }
                            style={styles.mosaicBtn(seleccionado)}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* BOTONES */}
                  <div style={styles.modalEditarFooterBtns}>
                    <button
                      type="button"
                      disabled={saving}
                      style={styles.modalEditarBtnCancel}
                      onClick={() => setRegistroEditar(null)}
                    >
                      Cancelar
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      style={{
                        ...styles.modalEditarBtnSave,
                        opacity: saving ? 0.6 : 1,
                      }}
                      onClick={() => {
                        if (!registroEditar?.identificado) {
                          mostrarAlerta(
                            "Por favor seleccione si está IDENTIFICADO o NO IDENTIFICADO."
                          );
                          return;
                        }
                        if (!registroEditar?.patrimonio_real) {
                          mostrarAlerta(
                            "Por favor seleccione una opción de Contra el Patrimonio."
                          );
                          return;
                        }
                        if (!registroEditar?.estado) {
                          mostrarAlerta("Por favor seleccione un Estado.");
                          return;
                        }
                        if (!registroEditar?.arresto_ciudadano) {
                          mostrarAlerta(
                            "Por favor seleccione una opción de Arresto."
                          );
                          return;
                        }

                        if (registroEditar.identificado === "IDENTIFICADO") {
                          const victimas = registroEditar.victimas || [];
                          for (let i = 0; i < victimas.length; i++) {
                            const v = victimas[i];
                            if (!v.nombre_victima && !v.edad && !v.id_relacion_v) {
                              mostrarAlerta(
                                `Ingrese al menos un dato (Nombre, Edad o Relación) para la víctima #${
                                  i + 1
                                }`
                              );
                              return;
                            }
                          }
                        }

                        setModalConfirmacionOpen(true);
                      }}
                    >
                      {saving ? "Guardando..." : "Actualizar cambios"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMACIÓN */}
      {modalConfirmacionOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0, 0, 0, 0.6)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 9999,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              padding: "24px",
              borderRadius: "16px",
              width: "min(92vw, 380px)",
              textAlign: "center",
              boxShadow: "0 25px 50px -12px rgb(0 0 0 / 0.25)",
            }}
          >
            <h3
              style={{
                color: "#024885",
                marginTop: 0,
                marginBottom: "12px",
                fontSize: "18px",
                fontWeight: 700,
              }}
            >
              ¿Confirmar cambios?
            </h3>
            <p
              style={{
                color: "#475569",
                fontSize: "13px",
                marginBottom: "20px",
                lineHeight: "1.4",
              }}
            >
              ¿Estás seguro de que deseas actualizar la información de este
              registro?
            </p>
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="button"
                style={{
                  flex: 1,
                  padding: "10px",
                  backgroundColor: "#e2e8f0",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: 600,
                  color: "#334155",
                }}
                onClick={() => setModalConfirmacionOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                style={{
                  flex: 1,
                  padding: "10px",
                  backgroundColor: "#024885",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: 700,
                }}
                onClick={() => {
                  setModalConfirmacionOpen(false);
                  handleGuardarCambios();
                }}
              >
                Sí, actualizar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OVERLAY PROGRESO AL GUARDAR */}
      {saving && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0,0,0,0.55)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 10000,
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              padding: "28px",
              borderRadius: "16px",
              width: "min(90vw, 320px)",
              textAlign: "center",
              boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
            }}
          >
            <Ionicons
              name={isFinished ? "checkmark-circle" : "cloud-upload"}
              size={44}
              color={MJM_BLUE}
            />
            <div
              style={{
                fontSize: "15px",
                fontWeight: 700,
                color: MJM_BLUE,
                marginTop: "10px",
                marginBottom: "14px",
              }}
            >
              {uploadStatus}
            </div>
            <div
              style={{
                width: "100%",
                height: "8px",
                backgroundColor: "#e2e8f0",
                borderRadius: "4px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${uploadProgress}%`,
                  height: "100%",
                  backgroundColor: MJM_BLUE,
                  transition: "width 0.15s ease",
                }}
              />
            </div>
            <div
              style={{
                marginTop: "8px",
                fontSize: "12px",
                color: "#64748b",
                fontWeight: 700,
              }}
            >
              {uploadProgress}%
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const dropdownStyles = {
  dropdownContainer: {
    borderRadius: 8,
    overflow: "hidden" as const,
    backgroundColor: "#FFFFFF",
    maxHeight: 180,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  dropdown: {
    backgroundColor: "#FFFFFF",
    borderRadius: 6,
    paddingHorizontal: 8,
    height: 45,
    width: "100%" as const,
  },
  itemContainer: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  itemText: {
    color: "#000000",
    fontSize: 12,
    fontWeight: "400" as const,
  },
  selectedText: {
    color: "#000000",
    fontSize: 12,
    fontWeight: "600" as const,
    flex: 1,
    marginRight: 10,
  },
  inputSearch: {
    height: 38,
    fontSize: 13,
    fontWeight: "400" as const,
    borderRadius: 6,
    color: "#000000",
    paddingHorizontal: 10,
    backgroundColor: "#F9F9F9",
  },
};

const styles: Record<string, any> = {
  btnSearch: {
    padding: "7px 14px",
    backgroundColor: MJM_BLUE,
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "11px",
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
  },
  btnRefresh: {
    padding: "7px 12px",
    backgroundColor: "#ffffff",
    color: MJM_BLUE,
    border: `1px solid ${MJM_BLUE}`,
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "11px",
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
  },
  btnCancelExport: {
    padding: "7px 12px",
    backgroundColor: "#f1f5f9",
    color: "#334155",
    border: "1px solid #cbd5e1",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "11px",
    fontWeight: 600,
  },
  btnExcel: {
    padding: "7px 14px",
    backgroundColor: "#16a34a",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "11px",
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
  },
  container: {
    padding: "14px 18px",
    backgroundColor: "#f8fafc",
    height: "100vh",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontWeight: "400",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "12px",
    flexWrap: "wrap",
    gap: "10px",
    flexShrink: 0,
  },
  tableCard: {
    backgroundColor: "white",
    borderRadius: "12px",
    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.05)",
    border: "1px solid #e2e8f0",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    position: "relative",
    flex: 1,
    minHeight: 0,
  },
  tableScrollContainer: {
    overflowX: "auto",
    overflowY: "auto",
    flex: 1,
  },
  table: { width: "100%", borderCollapse: "collapse", tableLayout: "fixed" },
  thead: {
    backgroundColor: "#024885",
    borderBottom: "2px solid #013663",
    textAlign: "left",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  th: {
    padding: "10px 8px",
    fontSize: "10px",
    fontWeight: 700,
    color: "#ffffff",
    textTransform: "uppercase",
    letterSpacing: "0.4px",
  },
  td: {
    padding: "10px 8px",
    borderBottom: "1px solid #e2e8f0",
    verticalAlign: "middle",
    overflow: "hidden",
    fontWeight: "400",
  },
  tr: { cursor: "pointer", transition: "background-color 0.2s" },
  celdaTruncadaContainer: {
    display: "block",
    width: "100%",
    maxWidth: "100%",
    overflow: "hidden",
    boxSizing: "border-box",
  },
  txtB: {
    fontSize: "12px",
    fontWeight: "400",
    color: "#1e293b",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    display: "block",
    width: "100%",
  },
  txtS: {
    fontSize: "11px",
    fontWeight: "400",
    color: "#024885",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    display: "block",
    width: "100%",
  },
  tableFooterPagination: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    padding: "10px 16px",
    borderTop: "1px solid #e2e8f0",
    backgroundColor: "#ffffff",
    position: "relative",
    flexShrink: 0,
  },
  selectRows: {
    padding: "6px 10px",
    borderRadius: "6px",
    border: "1px solid #e2e8f0",
    backgroundColor: "#ffffff",
    color: "#334155",
    fontSize: "10px",
    fontWeight: 600,
    outline: "none",
    cursor: "pointer",
  },
  paginationFlex: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
  btnPageNew: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "30px",
    height: "30px",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#ffffff",
    cursor: "pointer",
    boxShadow: "0 1px 2px rgb(0 0 0 / 0.05)",
  },
  pageInfoWrapper: {
    fontSize: "10px",
    fontWeight: "400",
    color: "#475569",
    width: "110px",
    textAlign: "center",
    display: "inline-block",
    userSelect: "none",
  },
  overlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
    backdropFilter: "blur(3px)",
    padding: "12px",
    boxSizing: "border-box",
  },
  modalDetail: {
    backgroundColor: "white",
    padding: "20px",
    borderRadius: "16px",
    width: "min(94vw, 760px)",
    maxWidth: "100%",
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 25px 50px -12px rgb(0 0 0 / 0.25)",
    overflow: "hidden",
    fontWeight: "400",
    boxSizing: "border-box",
  },
modalEditarOverlay: {
    position: "fixed",
    inset: 0,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    zIndex: 1000,
    backdropFilter: "blur(3px)",
    padding: "16px",
    boxSizing: "border-box",
    overflowY: "auto",
    overflowX: "auto", // 👈 Permite scroll horizontal en vez de recortar la columna
    display: "block",  // 👈 Elimina el bug de flexbox que corta el lado izquierdo
  },
  modalEditarBox: {
    backgroundColor: "#f8fafc",
    width: "100%",
    maxWidth: "1350px",
    margin: "20px auto", // 👈 Centrado seguro sin coordenadas negativas
    minWidth: 0,
    borderRadius: "10px",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 25px 50px -12px rgb(0 0 0 / 0.35)",
    overflow: "hidden",
    boxSizing: "border-box",
  },
  modalEditarHeader: {
    padding: "12px 18px",
    backgroundColor: "#024885",
    color: "#ffffff",
    fontWeight: 700,
    fontSize: "14px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexShrink: 0,
    width: "100%",
    boxSizing: "border-box",
  },
  modalEditarCloseBtn: {
    background: "transparent",
    border: "none",
    color: "#ffffff",
    fontSize: "16px",
    cursor: "pointer",
  },
  modalEditarBodyScroll: {
    flex: 1,
    overflowY: "auto",
    overflowX: "hidden",
    minHeight: 0,
    width: "100%",
    padding: "12px",
    boxSizing: "border-box",
  },
  modalEditarGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))", // 👈 4 columnas fijas en pantalla ancha
    gap: "12px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
  },
  modalEditarColumna: {
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    padding: "12px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
  },
  modalEditarColTitleLeft: {
    fontSize: "13px",
    color: "#024885",
    borderBottom: "2px solid #e2e8f0",
    paddingBottom: "6px",
  },
  modalEditarColTitleCenter: {
    fontSize: "13px",
    textAlign: "center",
    color: "#024885",
    borderBottom: "2px solid #e2e8f0",
    paddingBottom: "6px",
  },
  modalEditarFieldLabel: {
    fontSize: "11px",
    color: "#024885",
    fontWeight: 600,
  },
  modalEditarTextareaDesc: {
    width: "100%",
    padding: "6px",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    boxSizing: "border-box",
    textTransform: "uppercase",
    fontSize: "11px",
    resize: "none",
    height: "190px",
    marginTop: "4px",
    backgroundColor: "#ffffff",
    color: "#334155",
    cursor: "text",
    outline: "none",
  },
  modalEditarInputDisabled: {
    width: "100%",
    padding: "6px",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    boxSizing: "border-box",
    marginTop: "4px",
    textTransform: "uppercase",
    fontSize: "11px",
    backgroundColor: "#f1f5f9",
    color: "#64748b",
    cursor: "not-allowed",
  },
  modalEditarTextareaRef: {
    width: "100%",
    padding: "6px",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    boxSizing: "border-box",
    marginTop: "4px",
    textTransform: "uppercase",
    fontSize: "11px",
    resize: "none",
    height: "65px",
    backgroundColor: "#f1f5f9",
    color: "#64748b",
    cursor: "not-allowed",
  },
  modalEditarMedioGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(75px, 1fr))",
    gap: "4px",
    border: "1px solid #e2e8f0",
    padding: "4px",
    borderRadius: "4px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
  },
  modalEditarRelLabel: {
    fontSize: "9px",
    color: "#64748b",
    fontWeight: 600,
  },
  modalEditarRelSelect: {
    width: "100%",
    padding: "5px",
    fontSize: "10px",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    backgroundColor: "#fff",
    textTransform: "uppercase",
    boxSizing: "border-box",
    marginTop: "2px",
  },
  modalEditarFooterBtns: {
    padding: "10px 14px",
    display: "flex",
    gap: "10px",
    borderTop: "1px solid #e2e8f0",
    backgroundColor: "#ffffff",
    flexShrink: 0,
    width: "100%",
    boxSizing: "border-box",
  },
  modalEditarBtnCancel: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#e2e8f0",
    border: "none",
    borderRadius: "4px",
    cursor: "pointer",
    fontWeight: 600,
    color: "#334155",
  },
  modalEditarBtnSave: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#024885",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontWeight: 700,
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottom: "1px solid #e2e8f0",
    paddingBottom: "12px",
    flexShrink: 0,
  },
  modalBodyScrollable: {
    flex: 1,
    overflowY: "auto",
    marginTop: "12px",
    paddingRight: "4px",
    minHeight: 0,
  },
  btnClose: {
    background: "none",
    border: "none",
    fontSize: "18px",
    cursor: "pointer",
    color: "#94a3b8",
  },
  infoRowGrid: {
    display: "flex",
    flexDirection: "row",
    padding: "8px 0",
    borderBottom: "1px solid #f1f5f9",
    fontSize: "12px",
    alignItems: "center",
  },
  infoLabel: {
    width: "110px",
    flexShrink: 0,
    fontWeight: 700,
    color: "#475569",
  },
  infoValue: {
    color: "#1e293b",
    fontWeight: "400",
    wordBreak: "break-word",
    whiteSpace: "normal",
    minWidth: 0,
  },
  badge: {
    padding: "3px 8px",
    borderRadius: "12px",
    color: "white",
    fontSize: "10px",
    fontWeight: 700,
    display: "inline-block",
    marginTop: "4px",
  },
  filterCard: {
    backgroundColor: "white",
    padding: "12px 16px",
    borderRadius: "12px",
    marginBottom: "12px",
    boxShadow: "0 1px 3px rgb(0 0 0 / 0.1)",
    border: "1px solid #e2e8f0",
    flexShrink: 0,
  },
  filterRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: "12px",
    flexWrap: "wrap",
  },
  filterLabel: {
    fontSize: "10px",
    fontWeight: 700,
    color: "#475569",
    textTransform: "uppercase",
    display: "block",
    marginBottom: "4px",
  },
  inputDate: {
    padding: "5px 8px",
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    fontSize: "10px",
    fontWeight: "400",
    color: "#1e293b",
    outline: "none",
  },
  btnClearFilters: {
    padding: "6px 12px",
    backgroundColor: "#ef4444",
    color: "white",
    border: "none",
    borderRadius: "6px",
    fontSize: "10px",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
  },
  dropdownContainer: { position: "relative", display: "inline-block" },
  dropdownButton: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    padding: "7px 12px",
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "10px",
    fontWeight: 600,
    color: "#334155",
    minWidth: "170px",
  },
  dropdownMenu: {
    position: "absolute",
    top: "calc(100% + 4px)",
    left: 0,
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
    zIndex: 100,
    width: "260px",
    maxWidth: "90vw",
    padding: "8px",
    boxSizing: "border-box",
  },
  dropdownHeaderMenu: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: "6px",
    borderBottom: "1px solid #f1f5f9",
    marginBottom: "6px",
  },
  btnClearSelection: {
    background: "none",
    border: "none",
    color: "#ef4444",
    fontSize: "11px",
    fontWeight: 700,
    cursor: "pointer",
  },
  dropdownListScroll: {
    maxHeight: "160px",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  dropdownCheckboxItem: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "4px 6px",
    borderRadius: "4px",
    cursor: "pointer",
  },
  subFieldLabel: {
    fontSize: "10px",
    color: "#024885",
    fontWeight: 700,
    display: "block",
    marginBottom: "4px",
  },
  mosaicGrid2: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "4px",
    border: "1px solid #e2e8f0",
    padding: "4px",
    borderRadius: "4px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
  },
  mosaicBtn: (seleccionado: boolean) => ({
    padding: "7px 6px",
    fontSize: "10px",
    fontWeight: seleccionado ? 700 : 500,
    backgroundColor: seleccionado ? "#024885" : "#f8fafc",
    color: seleccionado ? "#fff" : "#1e293b",
    border: "1px solid",
    borderColor: seleccionado ? "#024885" : "#cbd5e1",
    borderRadius: "4px",
    cursor: "pointer",
    textAlign: "center" as const,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
    minWidth: 0,
  }),
  btnAddSmall: {
    backgroundColor: "#024885",
    color: "#fff",
    border: "none",
    borderRadius: "4px",
    padding: "4px 8px",
    fontSize: "10px",
    fontWeight: 700,
    cursor: "pointer",
  },
  involucradoCard: {
    backgroundColor: "#f8fafc",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    padding: "10px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    boxSizing: "border-box",
    marginBottom: "8px",
  },
  miniMosaicGroup: {
    display: "flex",
    gap: "4px",
    alignItems: "center",
    flexShrink: 0,
  },
  inputMini: (flexVal: number) => ({
    flex: `${flexVal} 1 0%`,
    minWidth: 0,
    padding: "5px",
    fontSize: "10px",
    fontWeight: "400",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    textTransform: "uppercase" as const,
    boxSizing: "border-box" as const,
  }),
  inputEdad: {
    width: "45px",
    flexShrink: 0,
    minWidth: 0,
    padding: "5px",
    fontSize: "10px",
    fontWeight: "400",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    textAlign: "center" as const,
    boxSizing: "border-box" as const,
  },
  btnDeleteMini: {
    flexShrink: 0,
    width: "26px",
    height: "26px",
    backgroundColor: "#fee2e2",
    color: "#dc2626",
    border: "1px solid #fca5a5",
    borderRadius: "4px",
    padding: 0,
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box" as const,
  },
};