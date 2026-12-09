import { Ionicons } from "@expo/vector-icons";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://192.168.100.24:3000";
const MJM_BLUE = "#024885";
const R2_DOMAIN_DEFAULT = "pub-bce5ad6110584baca6912e8944cd2051.r2.dev";

interface CatalogoItem {
  value: number | string;
  label: string;
}

export interface AgresorDetalle {
  id_detalle_agresor?: number | string;
  nombre_agresor?: string;
  placa_agresor?: string;
  edad?: number | string;
}

export interface VictimaDetalle {
  id_detalle_victima?: number | string;
  nombre_victima?: string;
  placa_victima?: string;
  edad?: number | string;
  id_relacion_v?: number | string;
}

export interface Ocurrencia {
  id_ocurrencia: number | string;
  fecha_reporte: string;
  turnr?: string;
  nombre_victima?: string;
  vehiculo_tipo?: string;
  vehiculo_placa?: string;
  coordenada?: number | string;
  id_modalidad?: number | string;
  distancia_metros?: number;
  placa_con_tipo?: string;
  tipo_asignacion?: string;
  codigo_seguimiento?: string;
  origen_descripcion?: string;
  fecha_evento: string;
  hora_alerta?: string;
  hora_llegada?: string;
  hora_repliegue?: string;
  ocurrencia_descripcion?: string;
  nombre_lugar?: string;
  unidad_encargada?: string;
  referencia?: string;
  persona_nombre_completo: string;
  persona_dni: string;
  numero_telefono?: number | string;
  camaras?: string[];
  entidades?: Array<string | { nombre_entidad?: string; label?: string }>;
  modalidad_nombre: string;
  nombre_informante?: string;
  pnp_nombre_completo?: string;
  victimas?: VictimaDetalle[];
  agresores?: AgresorDetalle[];
  fotos?: string[];
  lista_fotos?: string[];
}

const obtenerUrlFoto = (foto: any): string => {
  if (!foto) return "";
  let ruta =
    typeof foto === "string"
      ? foto
      : foto?.url_imagen || foto?.url || foto?.path || "";
  if (!ruta) return "";

  ruta = String(ruta).replace(/[\[\]'"]+/g, "").trim();
  const firstIndex = ruta.indexOf(R2_DOMAIN_DEFAULT);
  if (firstIndex !== -1) {
    const protocolIndex = ruta.lastIndexOf("http", firstIndex);
    const startIndex = protocolIndex !== -1 ? protocolIndex : firstIndex;
    const cleanSub = ruta.slice(startIndex);
    const matchExt = cleanSub.match(
      /^(https?:\/\/[^\s\)]+?\.(jpg|jpeg|png|webp|gif))/i
    );
    if (matchExt && matchExt[1]) {
      ruta = matchExt[1];
    } else {
      const secondIndex = cleanSub.indexOf(
        R2_DOMAIN_DEFAULT,
        R2_DOMAIN_DEFAULT.length
      );
      ruta = secondIndex !== -1 ? cleanSub.slice(0, secondIndex) : cleanSub;
    }
  }

  if (
    ruta.startsWith("http://") ||
    ruta.startsWith("https://") ||
    ruta.startsWith("data:image")
  ) {
    return ruta;
  }

  return `${API_URL.replace(/\/+$/, "")}${ruta.startsWith("/") ? "" : "/"}${ruta}`;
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
    const [, dd, mm, yyyy, hh = "12", mi = "00", ss = "00"] = matchDMY;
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
    const [, yyyy, mm, dd, hh = "12", mi = "00", ss = "00"] = matchYMD;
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

const sumarDiasISO = (fechaISO: string, dias: number): string => {
  if (!fechaISO) return "";
  const [y, m, d] = fechaISO.split("-").map(Number);
  if (!y || !m || !d) return "";
  const date = new Date(y, m - 1, d + dias);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
};

const construirTextoParaWord = (item: any): string => {
  const fechaEventoTexto = (() => {
    const d = parseFechaPeru(item.fecha_evento);
    return d
      ? d.toLocaleDateString("es-ES", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : item.fecha_evento || "S/F";
  })();

  const origenTexto =
    Array.isArray(item.camaras) && item.camaras.length > 0
      ? item.camaras.join(", ")
      : item.origen_descripcion || "---";

  const fotos = extraerFotos(item);
  const victimas = Array.isArray(item.victimas) ? item.victimas : [];
  const agresores = Array.isArray(item.agresores) ? item.agresores : [];

  const rawEntidades = item.entidades ?? item.entidades_json;
  let listaEntidades: string[] = [];
  if (Array.isArray(rawEntidades)) {
    listaEntidades = rawEntidades
      .map((e) => (typeof e === "string" ? e : e?.nombre_entidad || e?.label || ""))
      .filter(Boolean);
  } else if (typeof rawEntidades === "string" && rawEntidades.trim()) {
    try {
      const parsed = JSON.parse(rawEntidades);
      if (Array.isArray(parsed)) {
        listaEntidades = parsed
          .map((e) => (typeof e === "string" ? e : e?.nombre_entidad || e?.label || ""))
          .filter(Boolean);
      }
    } catch {
      listaEntidades = rawEntidades.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }

  const derivadoTexto =
    listaEntidades.length > 0
      ? listaEntidades.join(", ")
      : item.unidad_encargada || "SERENAZGO";

  const lineas = [
    `N° DE OCURRENCIA: ${item.codigo_seguimiento ? `${item.codigo_seguimiento}-GSC-SGS` : item.id_ocurrencia ?? "---"}`,
    `FECHA DE OCURRENCIA: ${fechaEventoTexto}`,
    `HORAS (ALERTA / LLEGADA / REPLIEGUE): ${item.hora_alerta ? String(item.hora_alerta).slice(0, 5) : "S/H"} / ${
      item.hora_llegada ? String(item.hora_llegada).slice(0, 5) : "S/H"
    } / ${item.hora_repliegue ? String(item.hora_repliegue).slice(0, 5) : "S/H"}`,
    `PERSONAL: ${item.persona_nombre_completo || "---"} (${item.persona_dni || "---"})`,
    `MODALIDAD: ${item.modalidad_nombre || "---"}`,
    `UNIDAD / PLACA: ${item.placa_con_tipo || "---"}`,
    `PERSONAL PNP: ${item.pnp_nombre_completo || item.pnp_completo || "---"}`,
    `ORIGEN ALERTA: ${origenTexto}`,
    `TIPO DE PATRULLAJE: ${item.tipo_patrullaje_nombre || "---"}`,
    `CONTRIBUYENTE: ${item.nombre_informante || "---"} - ${item.numero_telefono || "---"}`,
    `DERIVADO: ${derivadoTexto}`,
    `UBICACIÓN: ${item.nombre_lugar || item.label || "---"} (Ref: ${
      item.referencia || "Sin referencia"
    })`,
    `DATOS IMPORTANTES / SUCESO:`,
    item.ocurrencia_descripcion || "Sin descripción detallada.",
  ];

  if (victimas.length > 0) {
    lineas.push(``, `VÍCTIMAS Y/O PACIENTES / INVOLUCRADOS (${victimas.length}):`);
    victimas.forEach((v: any, idx: number) => {
      lineas.push(
        `- ${idx + 1}: ${v.nombre_victima || "S/N"}${v.edad ? ` | Edad: ${v.edad}` : ""}${
          v.placa_victima ? ` | Placa: ${v.placa_victima}` : ""
        }`
      );
    });
  }

  if (agresores.length > 0) {
    lineas.push(``, `PRESUNTOS AGRESORES (${agresores.length}):`);
    agresores.forEach((a: any, idx: number) => {
      lineas.push(
        `- ${idx + 1}: ${a.nombre_agresor || "S/N"}${a.edad ? ` | Edad: ${a.edad}` : ""}${
          a.placa_agresor ? ` | Placa: ${a.placa_agresor}` : ""
        }`
      );
    });
  }

  if (fotos.length > 0) {
    lineas.push(``, `EVIDENCIAS ADJUNTAS (${fotos.length}):`);
    fotos.forEach((url, i) => {
      lineas.push(`- Foto ${i + 1}: ${url}`);
    });
  }

  return lineas.join("\n");
};

export default function ReportesWebScreen() {
  const [loading, setLoading] = useState(false);
  const [reportesCompletos, setReportesCompletos] = useState<any[]>([]);
  const [paginaActual, setPaginaActual] = useState(1);
  const [registrosPorPagina, setRegistrosPorPagina] = useState(25);
  const [totalRegistrosBD, setTotalRegistrosBD] = useState(0);
  const [busquedaEjecutada, setBusquedaEjecutada] = useState(false);

  const hoy = new Date();
  const fechaHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(
    hoy.getDate()
  ).padStart(2, "0")}`;

  const [detalleSeleccionado, setDetalleSeleccionado] = useState<any | null>(null);
  const [copiadoExito, setCopiadoExito] = useState(false);

  const [listaModalidadesDisponibles, setListaModalidadesDisponibles] = useState<string[]>([]);
  const [modalidadesSeleccionadas, setModalidadesSeleccionadas] = useState<string[]>([]);
  const [dropdownModalidadesOpen, setDropdownModalidadesOpen] = useState(false);
  const [buscarEnModalidades, setBuscarEnModalidades] = useState("");

  const [fechaInicio, setFechaInicio] = useState("");
  const [horaInicio, setHoraInicio] = useState("00:00");
  const [fechaFin, setFechaFin] = useState("");
  const [horaFin, setHoraFin] = useState("23:59");

  const [qGeneral, setQGeneral] = useState("");
  const [qDatosCol, setQDatosCol] = useState("");
  const [qModalidadCol, setQModalidadCol] = useState("");
  const [qDireccionCol, setQDireccionCol] = useState("");
  const [qNombreCol, setQNombreCol] = useState("");

  const [filtrosAplicados, setFiltrosAplicados] = useState({
    fechaInicio: "",
    horaInicio: "00:00",
    fechaFin: "",
    horaFin: "23:59",
    modalidades: [] as string[],
    qGeneral: "",
    qDatos: "",
    qModalidad: "",
    qDireccion: "",
    qNombre: "",
  });

  const isMountedRef = useRef(true);
  const listAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      listAbortRef.current?.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!detalleSeleccionado) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetalleSeleccionado(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [detalleSeleccionado]);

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
        const items: CatalogoItem[] = lista
          .filter((m: any) => Number(m.value ?? m.id) !== 139)
          .map((m: any) => ({
            value: m.value ?? m.id,
            label: String(m.label ?? m.nombre ?? ""),
          }));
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

  useEffect(() => {
    if (!dropdownModalidadesOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest("#dropdown-modalidades-container")) {
        setDropdownModalidadesOpen(false);
      }
    };
    window.addEventListener("click", handleClickOutside);
    return () => window.removeEventListener("click", handleClickOutside);
  }, [dropdownModalidadesOpen]);

  const modalidadesFiltradasDropdown = useMemo(() => {
    const terms = normalizeText(buscarEnModalidades).trim().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return listaModalidadesDisponibles;
    return listaModalidadesDisponibles.filter((mod) => {
      const clean = normalizeText(mod);
      return terms.every((t) => clean.includes(t));
    });
  }, [listaModalidadesDisponibles, buscarEnModalidades]);

  const handleChangeFechaInicio = (nuevaFecha: string) => {
    setFechaInicio(nuevaFecha);
    if (!nuevaFecha) {
      setFechaFin("");
      setHoraInicio("00:00");
      setHoraFin("23:59");
      return;
    }
    setHoraInicio((prev) => prev || "00:00");
    if (!fechaFin || fechaFin < nuevaFecha) {
      setFechaFin(nuevaFecha);
      setHoraFin((prev) => prev || "23:59");
    } else {
      const maxDosDias = sumarDiasISO(nuevaFecha, 2);
      if (maxDosDias && fechaFin > maxDosDias) {
        setFechaFin(maxDosDias);
      }
    }
  };

  const handleChangeFechaFin = (nuevaFecha: string) => {
    setFechaFin(nuevaFecha);
    if (nuevaFecha) {
      setHoraFin((prev) => prev || "23:59");
      if (!horaInicio) setHoraInicio("00:00");
    }
  };

  const maxFechaFinPermitida = useMemo(() => {
    if (!fechaInicio) return fechaHoy;
    const masDosDias = sumarDiasISO(fechaInicio, 2);
    return masDosDias && masDosDias < fechaHoy ? masDosDias : fechaHoy;
  }, [fechaInicio, fechaHoy]);

  const validacionRango = useMemo(() => {
    if (!fechaInicio || !fechaFin) {
      return {
        valido: false,
        excedeDosDias: false,
        mensaje: "",
      };
    }

    const hIni = horaInicio || "00:00";
    const hFin = horaFin || "23:59";
    const dIni = new Date(`${fechaInicio}T${hIni}:00-05:00`);
    const dFin = new Date(`${fechaFin}T${hFin}:59-05:00`);

    if (Number.isNaN(dIni.getTime()) || Number.isNaN(dFin.getTime())) {
      return {
        valido: false,
        excedeDosDias: false,
        mensaje: "Fecha u hora inválida.",
      };
    }

    if (dIni > dFin) {
      return {
        valido: false,
        excedeDosDias: false,
        mensaje: "La fecha y hora de inicio no puede ser mayor a la de fin.",
      };
    }

    const DOS_DIAS_MS = 2 * 24 * 60 * 60 * 1000;
    if (dFin.getTime() - dIni.getTime() > DOS_DIAS_MS) {
      return {
        valido: false,
        excedeDosDias: true,
        mensaje:
          "Bloqueado: solo se permite buscar un rango máximo de 2 días (48 horas).",
      };
    }

    return {
      valido: true,
      excedeDosDias: false,
      mensaje: "",
    };
  }, [fechaInicio, horaInicio, fechaFin, horaFin]);

  const fetchOcurrencias = useCallback(async () => {
    if (
      !busquedaEjecutada ||
      !filtrosAplicados.fechaInicio ||
      !filtrosAplicados.fechaFin
    ) {
      setReportesCompletos([]);
      setTotalRegistrosBD(0);
      setLoading(false);
      return;
    }

    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 20000);

    setLoading(true);
    try {
      const fIniCompleta = `${filtrosAplicados.fechaInicio} ${
        filtrosAplicados.horaInicio || "00:00"
      }:00`;
      const fFinCompleta = `${filtrosAplicados.fechaFin} ${
        filtrosAplicados.horaFin || "23:59"
      }:59`;

      const params = new URLSearchParams({
        page: String(paginaActual),
        limit: String(registrosPorPagina),
        fecha_inicio: fIniCompleta,
        fecha_fin: fFinCompleta,
      });

      if (filtrosAplicados.modalidades.length > 0) {
        params.set("modalidades", filtrosAplicados.modalidades.join(","));
      }
      if (filtrosAplicados.qGeneral) params.set("q_general", filtrosAplicados.qGeneral);
      if (filtrosAplicados.qDatos) params.set("q_datos", filtrosAplicados.qDatos);
      if (filtrosAplicados.qModalidad)
        params.set("q_modalidad", filtrosAplicados.qModalidad);
      if (filtrosAplicados.qDireccion)
        params.set("q_direccion", filtrosAplicados.qDireccion);
      if (filtrosAplicados.qNombre) params.set("q_nombre", filtrosAplicados.qNombre);

      const response = await fetch(
        `${API_URL}/ocurrencias/listar/busqueda-rapida?${params.toString()}`,
        { signal: controller.signal }
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();

      if (!isMountedRef.current) return;

      if (json && json.success) {
        setReportesCompletos(json.data || []);
        setTotalRegistrosBD(json.total || 0);
      } else {
        setReportesCompletos([]);
        setTotalRegistrosBD(0);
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
  }, [busquedaEjecutada, paginaActual, registrosPorPagina, filtrosAplicados]);

  useEffect(() => {
    fetchOcurrencias();
  }, [fetchOcurrencias]);

  useEffect(() => {
    if (
      !busquedaEjecutada ||
      !filtrosAplicados.fechaInicio ||
      !filtrosAplicados.fechaFin
    ) {
      return;
    }

    const timerDebounce = setTimeout(() => {
      setPaginaActual(1);
      setFiltrosAplicados((prev) => ({
        ...prev,
        qGeneral: qGeneral.trim(),
        qDatos: qDatosCol.trim(),
        qModalidad: qModalidadCol.trim(),
        qDireccion: qDireccionCol.trim(),
        qNombre: qNombreCol.trim(),
      }));
    }, 400);

    return () => clearTimeout(timerDebounce);
  }, [
    qGeneral,
    qDatosCol,
    qModalidadCol,
    qDireccionCol,
    qNombreCol,
    busquedaEjecutada,
    filtrosAplicados.fechaInicio,
    filtrosAplicados.fechaFin,
  ]);

  const handleEjecutarBusqueda = () => {
    if (!validacionRango.valido) {
      if (validacionRango.mensaje && Platform.OS === "web") {
        window.alert(validacionRango.mensaje);
      }
      return;
    }

    setDropdownModalidadesOpen(false);
    setPaginaActual(1);
    setBusquedaEjecutada(true);

    setFiltrosAplicados({
      fechaInicio,
      horaInicio: horaInicio || "00:00",
      fechaFin,
      horaFin: horaFin || "23:59",
      modalidades: [...modalidadesSeleccionadas],
      qGeneral: qGeneral.trim(),
      qDatos: qDatosCol.trim(),
      qModalidad: qModalidadCol.trim(),
      qDireccion: qDireccionCol.trim(),
      qNombre: qNombreCol.trim(),
    });
  };

  const handleLimpiarTodo = () => {
    listAbortRef.current?.abort();
    setFechaInicio("");
    setHoraInicio("00:00");
    setFechaFin("");
    setHoraFin("23:59");
    setModalidadesSeleccionadas([]);
    setBuscarEnModalidades("");
    setDropdownModalidadesOpen(false);
    setQGeneral("");
    setQDatosCol("");
    setQModalidadCol("");
    setQDireccionCol("");
    setQNombreCol("");
    setPaginaActual(1);
    setBusquedaEjecutada(false);
    setReportesCompletos([]);
    setTotalRegistrosBD(0);

    setFiltrosAplicados({
      fechaInicio: "",
      horaInicio: "00:00",
      fechaFin: "",
      horaFin: "23:59",
      modalidades: [],
      qGeneral: "",
      qDatos: "",
      qModalidad: "",
      qDireccion: "",
      qNombre: "",
    });
  };

  const toggleModalidadFiltro = (mod: string) => {
    setModalidadesSeleccionadas((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const formatearFechaDDMMYYYY = (fechaStr: string) => {
    if (!fechaStr) return "";
    const d = parseFechaPeru(fechaStr);
    if (!d) return fechaStr;
    return `${String(d.getDate()).padStart(2, "0")}/${String(
      d.getMonth() + 1
    ).padStart(2, "0")}/${d.getFullYear()}`;
  };

  const totalPaginas = useMemo(() => {
    const paginas = Math.ceil(totalRegistrosBD / registrosPorPagina);
    return paginas > 0 ? paginas : 1;
  }, [totalRegistrosBD, registrosPorPagina]);

  const handleCopiarDetalleCompleto = async (item: any) => {
    const textoPlano = construirTextoParaWord(item);
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(textoPlano);
      } else if (typeof document !== "undefined") {
        const textarea = document.createElement("textarea");
        textarea.value = textoPlano;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiadoExito(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setCopiadoExito(false);
      }, 2000);
    } catch {
      if (Platform.OS === "web") {
        window.alert("No se pudo copiar automáticamente al portapapeles.");
      }
    }
  };

  const hayAlgoParaLimpiar =
    Boolean(fechaInicio || fechaFin) ||
    modalidadesSeleccionadas.length > 0 ||
    Boolean(qGeneral || qDatosCol || qModalidadCol || qDireccionCol || qNombreCol) ||
    busquedaEjecutada;

  return (
    <div style={styles.container}>
      <style>{`
        .link-evidencia-foto:hover {
          background-color: #f1f5f9 !important;
          border-color: #024885 !important;
          color: #024885 !important;
        }
        .link-evidencia-foto:hover + .tooltip-miniatura,
        .tooltip-miniatura:hover {
          display: block !important;
        }
        .fila-ocurrencia:hover {
          background-color: #f8fafc;
        }
      `}</style>

      {/* CABECERA */}
      <div style={styles.header}>
        <h2
          style={{
            color: MJM_BLUE,
            margin: 0,
            fontWeight: 700,
            fontSize: "20px",
          }}
        >
          {busquedaEjecutada
            ? `Total Registros Encontrados: ${totalRegistrosBD} registros`
            : "Búsqueda por Fecha y Hora de Ocurrencia"}
        </h2>
      </div>

      {/* PANEL SUPERIOR */}
      <div style={styles.filterCard}>
        <div style={styles.topControlsLayout}>
          <div
            style={{
              ...styles.rangoBoxUX,
              borderColor: validacionRango.excedeDosDias ? "#fca5a5" : "#bae6fd",
              backgroundColor: validacionRango.excedeDosDias ? "#fef2f2" : "#f0f9ff",
            }}
          >
            <div style={styles.rangoHeaderUX}>
              <span style={styles.rangoTituloUX}>
                <Ionicons name="time-outline" size={14} color={MJM_BLUE} />{" "}
                RANGO DE OCURRENCIA (MÁXIMO 2 DÍAS)
              </span>
              <span style={styles.rangoBadgeUX}>Por defecto: 00:00 a 23:59</span>
            </div>

            <div style={styles.rangoInputsGridUX}>
              <div>
                <label style={styles.filterLabel}>DESDE (FECHA Y HORA):</label>
                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <input
                    type="date"
                    max={fechaHoy}
                    value={fechaInicio ?? ""}
                    onChange={(e) => handleChangeFechaInicio(e.target.value)}
                    style={styles.inputDate}
                  />
                  <input
                    type="time"
                    value={horaInicio ?? ""}
                    disabled={!fechaInicio}
                    onChange={(e) => setHoraInicio(e.target.value)}
                    style={{
                      ...styles.inputDate,
                      opacity: fechaInicio ? 1 : 0.5,
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={styles.filterLabel}>HASTA (FECHA Y HORA):</label>
                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <input
                    type="date"
                    min={fechaInicio || undefined}
                    max={maxFechaFinPermitida}
                    value={fechaFin ?? ""}
                    disabled={!fechaInicio}
                    onChange={(e) => handleChangeFechaFin(e.target.value)}
                    style={{
                      ...styles.inputDate,
                      opacity: fechaInicio ? 1 : 0.5,
                    }}
                  />
                  <input
                    type="time"
                    value={horaFin ?? ""}
                    disabled={!fechaFin}
                    onChange={(e) => setHoraFin(e.target.value)}
                    style={{
                      ...styles.inputDate,
                      opacity: fechaFin ? 1 : 0.5,
                    }}
                  />
                </div>
              </div>
            </div>

            {validacionRango.mensaje && (
              <div style={styles.rangoAlertaUX}>{validacionRango.mensaje}</div>
            )}
          </div>

          <div style={styles.rightActionsBox}>
            <div
              id="dropdown-modalidades-container"
              style={{
                ...styles.dropdownContainer,
                opacity: validacionRango.valido ? 1 : 0.55,
              }}
            >
              <label style={styles.filterLabel}>MODALIDAD (ESCRIBIR PARA BUSCAR):</label>
              <button
                type="button"
                onClick={() => {
                  if (!validacionRango.valido) return;
                  setDropdownModalidadesOpen((prev) => {
                    const next = !prev;
                    if (!next) setBuscarEnModalidades("");
                    return next;
                  });
                }}
                disabled={!validacionRango.valido}
                style={{
                  ...styles.dropdownButton,
                  cursor: validacionRango.valido ? "pointer" : "not-allowed",
                }}
              >
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {modalidadesSeleccionadas.length === 0
                    ? "Seleccionar o escribir modalidad..."
                    : `Modalidades (${modalidadesSeleccionadas.length})`}
                </span>
                <Ionicons
                  name={dropdownModalidadesOpen ? "chevron-up" : "chevron-down"}
                  size={14}
                  color="#334155"
                />
              </button>

              {dropdownModalidadesOpen && validacionRango.valido && (
                <div style={styles.dropdownMenu}>
                  <div style={styles.dropdownSearchBox}>
                    <Ionicons name="search" size={13} color="#64748b" />
                    <input
                      type="text"
                      autoFocus
                      placeholder="Escribe para filtrar modalidades..."
                      value={buscarEnModalidades ?? ""}
                      onChange={(e) => setBuscarEnModalidades(e.target.value)}
                      style={styles.dropdownSearchInput}
                    />
                    {buscarEnModalidades && (
                      <button
                        type="button"
                        onClick={() => setBuscarEnModalidades("")}
                        style={styles.btnClearInputMini}
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div style={styles.dropdownHeaderMenu}>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: "700",
                        color: MJM_BLUE,
                      }}
                    >
                      {modalidadesFiltradasDropdown.length} RESULTADOS
                    </span>
                    {modalidadesSeleccionadas.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setModalidadesSeleccionadas([])}
                        style={styles.btnClearSelection}
                      >
                        Limpiar selección
                      </button>
                    )}
                  </div>

                  <div style={styles.dropdownListScroll}>
                    {modalidadesFiltradasDropdown.length === 0 ? (
                      <div
                        style={{
                          fontSize: "11px",
                          color: "#64748b",
                          padding: "8px",
                          textAlign: "center",
                        }}
                      >
                        No hay modalidades que coincidan.
                      </div>
                    ) : (
                      modalidadesFiltradasDropdown.map((mod) => (
                        <label key={mod} style={styles.dropdownCheckboxItem}>
                          <input
                            type="checkbox"
                            checked={modalidadesSeleccionadas.includes(mod)}
                            onChange={() => toggleModalidadFiltro(mod)}
                          />
                          <span style={{ fontSize: "11px", color: "#1e293b" }}>
                            {mod}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <button
                type="button"
                onClick={handleEjecutarBusqueda}
                disabled={!validacionRango.valido || loading}
                style={{
                  ...styles.btnSearch,
                  backgroundColor: validacionRango.valido ? MJM_BLUE : "#94a3b8",
                  cursor: validacionRango.valido ? "pointer" : "not-allowed",
                }}
              >
                <Ionicons name="search" size={14} color="white" /> Buscar
              </button>

              {hayAlgoParaLimpiar && (
                <button
                  type="button"
                  onClick={handleLimpiarTodo}
                  style={styles.btnClearFilters}
                >
                  <Ionicons name="reload" size={14} color="white" /> Limpiar
                </button>
              )}
            </div>
          </div>
        </div>

        {busquedaEjecutada && (
          <div style={styles.globalModalSearchBar}>
            <label style={styles.filterLabel}>
              BÚSQUEDA GENERAL
            </label>
            <div style={styles.globalSearchInputWrapper}>
              <Ionicons name="search-outline" size={15} color={MJM_BLUE} />
              <input
                type="text"
                placeholder="Buscar en los detalles"
                value={qGeneral ?? ""}
                onChange={(e) => setQGeneral(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleEjecutarBusqueda()}
                style={styles.globalSearchInput}
              />
              {qGeneral && (
                <button
                  type="button"
                  onClick={() => setQGeneral("")}
                  style={styles.btnClearInputMini}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* TABLA PRINCIPAL */}
      <div style={styles.tableCard}>
        <div style={styles.tableScrollContainer}>
          <table
            style={{
              ...styles.table,
              tableLayout: "fixed",
              width: "100%",
              borderCollapse: "collapse",
            }}
          >
            <thead>
              <tr style={styles.thead}>
                <th
                  style={{
                    ...styles.th,
                    width: "5%",
                    textAlign: "center",
                    borderRight: "1px solid #1e6091",
                  }}
                >
                  N°
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "9%",
                    textAlign: "center",
                    borderRight: "1px solid #1e6091",
                  }}
                >
                  FECHA OCURRENCIA
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "8%",
                    textAlign: "center",
                    borderRight: "1px solid #1e6091",
                  }}
                >
                  HORA OCURRENCIA
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "24%",
                    textAlign: "center",
                    borderRight: "1px solid #1e6091",
                  }}
                >
                  DATOS IMPORTANTES
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "18%",
                    textAlign: "center",
                    borderRight: "1px solid #1e6091",
                  }}
                >
                  MODALIDAD
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "18%",
                    textAlign: "center",
                    borderRight: "1px solid #1e6091",
                  }}
                >
                  LUGAR
                </th>
                <th
                  style={{
                    ...styles.th,
                    width: "18%",
                    textAlign: "center",
                  }}
                >
                  PERSONAL
                </th>
              </tr>

              {busquedaEjecutada && (
                <tr style={styles.excelFilterRow}>
                  <th style={styles.excelFilterCell}>
                    <span style={{ color: "#94a3b8", fontSize: "10px" }}>—</span>
                  </th>
                  <th style={styles.excelFilterCell}>
                    <span style={{ color: "#94a3b8", fontSize: "10px" }}>Rango</span>
                  </th>
                  <th style={styles.excelFilterCell}>
                    <span style={{ color: "#94a3b8", fontSize: "10px" }}>Rango</span>
                  </th>

                  <th style={styles.excelFilterCell}>
                    <div style={styles.colSearchBox}>
                      <input
                        type="text"
                        placeholder="Filtrar palabra..."
                        value={qDatosCol ?? ""}
                        onChange={(e) => setQDatosCol(e.target.value)}
                        style={styles.colSearchInput}
                      />
                      {qDatosCol && (
                        <button
                          type="button"
                          onClick={() => setQDatosCol("")}
                          style={styles.btnClearInputMini}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </th>

                  <th style={styles.excelFilterCell}>
                    <div style={styles.colSearchBox}>
                      <input
                        type="text"
                        placeholder="Filtrar modalidad..."
                        value={qModalidadCol ?? ""}
                        onChange={(e) => setQModalidadCol(e.target.value)}
                        style={styles.colSearchInput}
                      />
                      {qModalidadCol && (
                        <button
                          type="button"
                          onClick={() => setQModalidadCol("")}
                          style={styles.btnClearInputMini}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </th>

                  <th style={styles.excelFilterCell}>
                    <div style={styles.colSearchBox}>
                      <input
                        type="text"
                        placeholder="Filtrar dirección/lugar..."
                        value={qDireccionCol ?? ""}
                        onChange={(e) => setQDireccionCol(e.target.value)}
                        style={styles.colSearchInput}
                      />
                      {qDireccionCol && (
                        <button
                          type="button"
                          onClick={() => setQDireccionCol("")}
                          style={styles.btnClearInputMini}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </th>

                  <th style={styles.excelFilterCell}>
                    <div style={styles.colSearchBox}>
                      <input
                        type="text"
                        placeholder="Filtrar nombre..."
                        value={qNombreCol ?? ""}
                        onChange={(e) => setQNombreCol(e.target.value)}
                        style={styles.colSearchInput}
                      />
                      {qNombreCol && (
                        <button
                          type="button"
                          onClick={() => setQNombreCol("")}
                          style={styles.btnClearInputMini}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </th>
                </tr>
              )}
            </thead>

            <tbody>
              {!busquedaEjecutada ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      textAlign: "center",
                      padding: "56px 20px",
                      color: "#64748b",
                      fontSize: "13px",
                    }}
                  >
                    Selecciona un rango de fecha y hora de ocurrencia (máximo 2 días) y
                    presiona <strong style={{ color: MJM_BLUE }}>Buscar</strong> para mostrar
                    los resultados.
                  </td>
                </tr>
              ) : loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "32px" }}>
                    Cargando registros...
                  </td>
                </tr>
              ) : reportesCompletos.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "32px" }}>
                    No se encontraron registros con los filtros ingresados.
                  </td>
                </tr>
              ) : (
                reportesCompletos.map((item) => {
                  const fotosItem = extraerFotos(item);
                  const fechaEvtFormateada = item.fecha_evento
                    ? formatearFechaDDMMYYYY(item.fecha_evento)
                    : "S/F";

                  return (
                    <tr
                      key={item.id_ocurrencia}
                      className="fila-ocurrencia"
                      style={styles.tr}
                      onClick={() => {
                        setCopiadoExito(false);
                        setDetalleSeleccionado(item);
                      }}
                    >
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
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={String(item.id_ocurrencia)}
                        >
                          #{item.id_ocurrencia}
                        </div>
                      </td>

                      <td
                        style={{
                          ...styles.td,
                          borderRight: "1px solid #e2e8f0",
                          backgroundColor: "#e8f5fd",
                          borderLeft: `3px solid ${MJM_BLUE}`,
                        }}
                      >
                        <div
                          style={{
                            ...styles.txtB,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            fontSize: "12px",
                            textAlign: "center",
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
                          backgroundColor: "#e8f5fd",
                          borderLeft: `3px solid ${MJM_BLUE}`,
                        }}
                      >
                        <div style={styles.celdaTruncadaContainer}>
                          <div
                            style={{
                              ...styles.txtB,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              textAlign: "center",
                            }}
                          >
                            {item.hora_alerta ? String(item.hora_alerta).slice(0, 5) : "---"}
                          </div>
                        </div>
                      </td>

                      <td style={{ ...styles.td, borderRight: "1px solid #e2e8f0",  borderLeft: `3px solid ${MJM_BLUE}`,}}>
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
                                color: MJM_BLUE,
                                fontWeight: "700",
                                fontSize: "11px",
                              }}
                            >
                              ({fotosItem.length} fotos adjuntas)
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ ...styles.td, borderRight: "1px solid #e2e8f0" }}>
                        <div
                          style={{
                            fontSize: "12px",
                            fontWeight: "400",
                            color: "#1e293b",
                            whiteSpace: "normal",
                            wordBreak: "break-word",
                            lineHeight: "1.35",
                          }}
                          title={item.modalidad_nombre || "---"}
                        >
                          {item.modalidad_nombre || "---"}
                        </div>
                      </td>

                      <td style={{ ...styles.td, borderRight: "1px solid #e2e8f0" }}>
                        <div style={styles.celdaTruncadaContainer}>
                          <div
                            style={{
                              ...styles.txtB,
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                            }}
                            title={item.label || item.via_nombre || "---"}
                          >
                            {item.nombre_lugar || "---"}
                          </div>
                          <div
                            style={{
                              ...styles.txtS,
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                            }}
                            title={item.referencia || "Sin referencia"}
                          >
                            Ref: {item.referencia || "Sin referencia"}
                          </div>
                        </div>
                      </td>

                      <td style={{ ...styles.td, verticalAlign: "top" }}>
                        <div style={styles.celdaTruncadaContainer}>
                          <div
                            style={{
                              ...styles.txtB,
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                            }}
                            title={item.persona_nombre_completo}
                          >
                            {item.persona_nombre_completo || "---"}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {busquedaEjecutada && (
      <div
  className="tabla-footer-responsive"
  style={styles.tableFooterPagination}
>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginRight: "auto",
              }}
            >
              <span style={{ fontSize: "11px", color: "#475569", fontWeight: "600" }}>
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

              <span style={{ fontSize: "12px", color: MJM_BLUE, marginLeft: "10px" }}>
                Total encontrados: <strong>{totalRegistrosBD}</strong>
                {filtrosAplicados.fechaInicio && filtrosAplicados.fechaFin && (
                  <span
                    style={{
                      fontSize: "11px",
                      color: "#64748b",
                      fontWeight: "normal",
                      marginLeft: "6px",
                    }}
                  >
                    ({formatearFechaDDMMYYYY(filtrosAplicados.fechaInicio)}{" "}
                    {filtrosAplicados.horaInicio} al{" "}
                    {formatearFechaDDMMYYYY(filtrosAplicados.fechaFin)}{" "}
                    {filtrosAplicados.horaFin})
                  </span>
                )}
              </span>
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
                Página {paginaActual} de {totalPaginas}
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
        )}
      </div>

      {/* MODAL DETALLE CON BOTÓN COPIAR PARA WORD */}
      <Modal
        visible={Boolean(detalleSeleccionado)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDetalleSeleccionado(null)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setDetalleSeleccionado(null)}
          />
          <View style={styles.modalDetail}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                  N° de Ocurrencia:{" "}
                  {detalleSeleccionado?.codigo_seguimiento
                    ? `${detalleSeleccionado.codigo_seguimiento}-GSC-SGS`
                    : detalleSeleccionado?.id_ocurrencia ?? "---"}
                </Text>
              </View>

              {/* BOTÓN COPIAR PARA WORD */}
              <button
                type="button"
                onClick={() => handleCopiarDetalleCompleto(detalleSeleccionado)}
                style={{
                  ...styles.btnCopyWord,
                  backgroundColor: copiadoExito ? "#16a34a" : MJM_BLUE,
                }}
                title="Copiar informe completo formateado al portapapeles"
              >
                <Ionicons
                  name={copiadoExito ? "checkmark-circle" : "copy-outline"}
                  size={15}
                  color="#ffffff"
                />
                <span>{copiadoExito ? "¡Copiado!" : "Copiar"}</span>
              </button>

              <button
                type="button"
                onClick={() => setDetalleSeleccionado(null)}
                style={styles.btnClose}
              >
                ✕
              </button>
            </View>

            {detalleSeleccionado && (
              <ScrollView
                style={styles.modalBodyScrollable}
                contentContainerStyle={{ paddingBottom: 20 }}
                showsVerticalScrollIndicator={true}
              >
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div
                    style={{
                      gridColumn: "span 2",
                      padding: "12px",
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "8px",
                    }}
                  >
                    <strong
                      style={{
                        color: MJM_BLUE,
                        fontSize: "13px",
                        display: "block",
                        marginBottom: "10px",
                      }}
                    >
                      <span
                        style={{
                          ...styles.infoValue,
                          fontWeight: "700",
                          color: MJM_BLUE,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          maxWidth: "100%",
                          display: "inline-block",
                        }}
                        title={detalleSeleccionado.modalidad_nombre || "---"}
                      >
                        {detalleSeleccionado.modalidad_nombre || "---"}
                      </span>
                    </strong>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Personal:</span>
                      <span style={styles.infoValue}>
                        {detalleSeleccionado.persona_nombre_completo || "---"} (
                        {detalleSeleccionado.persona_dni || "---"})
                      </span>
                    </div>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Origen:</span>
                      <span style={styles.infoValue}>
                        {detalleSeleccionado.origen_descripcion || "---"} (
                        {detalleSeleccionado.tipo_patrullaje_nombre || "---"})
                      </span>
                    </div>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Unidad Vehicular:</span>
                      <span style={styles.infoValue}>
                        {Array.isArray(detalleSeleccionado.vehiculos)
                          ? detalleSeleccionado.vehiculos.join(", ") || "---"
                          : detalleSeleccionado.placa_con_tipo || "---"}
                      </span>
                    </div>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Personal PNP:</span>
                      <span style={styles.infoValue}>
                        {detalleSeleccionado.pnp_nombre_completo ||
                          detalleSeleccionado.pnp_completo ||
                          "---"}
                      </span>
                    </div>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Cámara(s):</span>
                      <span style={styles.infoValue}>
                        {Array.isArray(detalleSeleccionado.camaras) &&
                        detalleSeleccionado.camaras.length > 0 ? (
                          <ol style={{ margin: 0, paddingLeft: "20px" }}>
                            {detalleSeleccionado.camaras.map((camara: any, index: number) => (
                              <li key={index}>{camara}</li>
                            ))}
                          </ol>
                        ) : (
                          <span>---</span>
                        )}
                      </span>
                    </div>
                  </div>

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
                        color: MJM_BLUE,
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

                    <div
                      style={{
                        ...styles.infoRowGrid,
                        display: "flex",
                        justifyContent: "space-between",
                        width: "100%",
                      }}
                    >
                      <div style={{ textAlign: "center", flex: 1 }}>
                        <span style={styles.infoLabel}>Hora Alerta:</span>
                        <div style={styles.infoValue}>
                          {detalleSeleccionado.hora_alerta
                            ? String(detalleSeleccionado.hora_alerta).slice(0, 5)
                            : "S/H"}
                        </div>
                      </div>

                      <div
                        style={{
                          textAlign: "center",
                          flex: 1,
                          borderLeft: "1px solid #eee",
                          borderRight: "1px solid #eee",
                        }}
                      >
                        <span style={styles.infoLabel}>Hora Llegada:</span>
                        <div style={styles.infoValue}>
                          {detalleSeleccionado.hora_llegada
                            ? String(detalleSeleccionado.hora_llegada).slice(0, 5)
                            : "S/H"}
                        </div>
                      </div>
                      <div style={{ textAlign: "center", flex: 1 }}>
                        <span style={styles.infoLabel}>Hora Repliegue:</span>
                        <div style={styles.infoValue}>
                          {detalleSeleccionado.hora_repliegue
                            ? String(detalleSeleccionado.hora_repliegue).slice(0, 5)
                            : "S/H"}
                        </div>
                      </div>
                    </div>

                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Ubicación:</span>
                      <span style={styles.infoValue}>
                        {detalleSeleccionado.nombre_lugar || "---"}
                        <span style={{ color: "#64748b", fontSize: "12px" }}>
                          {" "}
                          (Ref: {detalleSeleccionado.referencia || "Sin referencia"})
                        </span>
                      </span>
                    </div>
                  </div>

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
                        color: MJM_BLUE,
                        fontSize: "13px",
                        display: "block",
                        marginBottom: "10px",
                      }}
                    >
                      Contacto y derivación:
                    </strong>
                    <div style={styles.infoRowGrid}>
                      <span style={styles.infoLabel}>Contribuyente:</span>
                      <span style={styles.infoValue}>
                        {detalleSeleccionado.nombre_informante || "-"} -{" "}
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

                          let listaEntidades: string[] = [];
                          if (Array.isArray(rawEntidades)) {
                            listaEntidades = rawEntidades
                              .map((e) =>
                                typeof e === "string"
                                  ? e
                                  : e?.nombre_entidad || e?.label || ""
                              )
                              .filter(Boolean);
                          } else if (
                            typeof rawEntidades === "string" &&
                            rawEntidades.trim()
                          ) {
                            try {
                              const parsed = JSON.parse(rawEntidades);
                              if (Array.isArray(parsed)) {
                                listaEntidades = parsed
                                  .map((e) =>
                                    typeof e === "string"
                                      ? e
                                      : e?.nombre_entidad || e?.label || ""
                                  )
                                  .filter(Boolean);
                              }
                            } catch {
                              listaEntidades = rawEntidades
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean);
                            }
                          }

                          if (listaEntidades.length > 0) {
                            return (
                              <ol style={{ margin: 0, paddingLeft: "20px" }}>
                                {listaEntidades.map((entidad, index) => (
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

                {/* VÍCTIMAS Y AGRESORES */}
                {((detalleSeleccionado.victimas?.length || 0) > 0 ||
                  (detalleSeleccionado.agresores?.length || 0) > 0) && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "14px",
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "8px",
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "14px",
                    }}
                  >
                    <div>
                      <span
                        style={{
                          display: "block",
                          color: MJM_BLUE,
                          fontWeight: "700",
                          fontSize: "12px",
                          marginBottom: "8px",
                          borderBottom: "1px solid #e2e8f0",
                          paddingBottom: "4px",
                        }}
                      >
                        VÍCTIMAS Y/O PACIENTES ({(detalleSeleccionado.victimas || []).length})
                      </span>
                      {(detalleSeleccionado.victimas || []).length === 0 ? (
                        <span style={{ fontSize: "12px", color: "#64748b" }}>---</span>
                      ) : (
                        (detalleSeleccionado.victimas || []).map((v: any, idx: number) => (
                          <div
                            key={idx}
                            style={{
                              fontSize: "12px",
                              color: "#1e293b",
                              marginBottom: "6px",
                              paddingLeft: "6px",
                              borderLeft: `2px solid ${MJM_BLUE}`,
                            }}
                          >
                            <strong>{v.nombre_victima || "S/N"}</strong>
                            {v.edad ? ` • Edad: ${v.edad}` : ""}
                            {v.placa_victima ? ` • Placa: ${v.placa_victima}` : ""}
                          </div>
                        ))
                      )}
                    </div>

                    <div>
                      <span
                        style={{
                          display: "block",
                          color: "#b91c1c",
                          fontWeight: "700",
                          fontSize: "12px",
                          marginBottom: "8px",
                          borderBottom: "1px solid #e2e8f0",
                          paddingBottom: "4px",
                        }}
                      >
                        PRESUNTOS AGRESORES ({(detalleSeleccionado.agresores || []).length})
                      </span>
                      {(detalleSeleccionado.agresores || []).length === 0 ? (
                        <span style={{ fontSize: "12px", color: "#64748b" }}>---</span>
                      ) : (
                        (detalleSeleccionado.agresores || []).map((a: any, idx: number) => (
                          <div
                            key={idx}
                            style={{
                              fontSize: "12px",
                              color: "#1e293b",
                              marginBottom: "6px",
                              paddingLeft: "6px",
                              borderLeft: "2px solid #b91c1c",
                            }}
                          >
                            <strong>{a.nombre_agresor || "S/N"}</strong>
                            {a.edad ? ` • Edad: ${a.edad}` : ""}
                            {a.placa_agresor ? ` • Placa: ${a.placa_agresor}` : ""}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* EVIDENCIAS */}
                {(() => {
                  const fotosArray = extraerFotos(detalleSeleccionado);
                  if (fotosArray.length === 0) return null;

                  return (
                    <div style={{ marginTop: "16px" }}>
                      <strong style={styles.sectionTitle}>
                        Evidencias Adjuntas ({fotosArray.length}):
                      </strong>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "8px",
                          marginTop: "8px",
                        }}
                      >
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
                                gap: "6px",
                                padding: "6px 12px",
                                backgroundColor: "#f1f5f9",
                                border: "1px solid #cbd5e1",
                                borderRadius: "6px",
                                color: MJM_BLUE,
                                fontSize: "12px",
                                fontWeight: "400",
                                textDecoration: "none",
                                cursor: "pointer",
                              }}
                              className="link-evidencia-foto"
                            >
                              <span>📷 Ver Foto {idx + 1}</span>
                            </a>

                            <div
                              className="tooltip-miniatura"
                              style={{
                                display: "none",
                                position: "absolute",
                                bottom: "105%",
                                left: "50%",
                                transform: "translateX(-50%)",
                                padding: "4px",
                                background: "#fff",
                                border: "1px solid #cbd5e1",
                                borderRadius: "6px",
                                boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
                                zIndex: 100,
                                width: "130px",
                                height: "130px",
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
                                alt={`Preview ${idx + 1}`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div style={{ marginTop: "16px" }}>
                  <strong style={styles.sectionTitle}>Descripción / Suceso:</strong>
                  <div
                    style={{
                      ...styles.descBox,
                      width: "100%",
                      padding: "12px",
                      fontSize: "13px",
                      color: "#1e293b",
                      boxSizing: "border-box",
                      whiteSpace: "pre-line",
                    }}
                  >
                    {detalleSeleccionado.ocurrencia_descripcion ||
                      "Sin descripción detallada."}
                  </div>
                </div>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </div>
  );
}

const styles: Record<string, any> = {
  
  container: {
    padding: "24px",
    backgroundColor: "#f8fafc",
    minHeight: "100vh",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "16px",
    flexWrap: "wrap",
    gap: "12px",
  },
  btnSearch: {
    padding: "8px 16px",
    backgroundColor: MJM_BLUE,
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
  },
  btnCopyWord: {
    padding: "7px 12px",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    transition: "background-color 0.2s ease",
  },
  filterCard: {
    backgroundColor: "white",
    padding: "16px 20px",
    borderRadius: "12px",
    marginBottom: "16px",
    boxShadow: "0 1px 3px rgb(0 0 0 / 0.1)",
    border: "1px solid #e2e8f0",
  },
  topControlsLayout: {
    display: "flex",
    flexWrap: "wrap",
    gap: "16px",
    alignItems: "stretch",
    justifyContent: "space-between",
  },
  rangoBoxUX: {
    flex: "1 1 540px",
    border: "1px solid #bae6fd",
    borderRadius: "10px",
    padding: "12px 14px",
  },
  rangoHeaderUX: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    marginBottom: "10px",
  },
  rangoTituloUX: {
    fontSize: "11px",
    fontWeight: "700",
    color: MJM_BLUE,
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    letterSpacing: "0.3px",
  },
  rangoBadgeUX: {
    fontSize: "10px",
    fontWeight: "600",
    color: "#0369a1",
    backgroundColor: "#e0f2fe",
    padding: "2px 8px",
    borderRadius: "999px",
  },
  rangoInputsGridUX: {
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    alignItems: "center",
  },
  rangoAlertaUX: {
    marginTop: "8px",
    fontSize: "11px",
    fontWeight: "700",
    color: "#b91c1c",
  },
  rightActionsBox: {
    display: "flex",
    flexWrap: "wrap",
    gap: "12px",
    alignItems: "flex-end",
    justifyContent: "flex-end",
  },
  globalModalSearchBar: {
    marginTop: "14px",
    paddingTop: "12px",
    borderTop: "1px solid #e2e8f0",
  },
  globalSearchInputWrapper: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "7px 12px",
    borderRadius: "8px",
    border: "1px solid #93c5fd",
    backgroundColor: "#f8fafc",
  },
  globalSearchInput: {
    flex: 1,
    border: "none",
    outline: "none",
    fontSize: "12px",
    color: "#000000",
    backgroundColor: "transparent",
    minWidth: 0,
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
  width: "100%",
  height: "auto",
  maxHeight: "calc(100vh - 300px)",
  minHeight: "300px",
  boxSizing: "border-box",
},

tableScrollContainer: {
  overflowX: "auto",
  overflowY: "auto",
  flex: "1 1 auto",
  minHeight: 0,
  width: "100%",
  WebkitOverflowScrolling: "touch",
},
  table: { width: "100%", borderCollapse: "collapse", tableLayout: "fixed" },
  thead: {
    backgroundColor: MJM_BLUE,
    textAlign: "left",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  th: {
    padding: "11px 12px",
    fontSize: "10px",
    fontWeight: "700",
    color: "#ffffff",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  excelFilterRow: {
    backgroundColor: "#f1f5f9",
    borderBottom: "2px solid #cbd5e1",
    position: "sticky",
    top: "33px",
    zIndex: 9,
  },
  excelFilterCell: {
    padding: "6px 8px",
    borderRight: "1px solid #e2e8f0",
    textAlign: "center",
    fontWeight: "normal",
  },
  colSearchBox: {
    display: "flex",
    alignItems: "center",
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: "5px",
    padding: "3px 7px",
    gap: "4px",
  },
  colSearchInput: {
    flex: 1,
    border: "none",
    outline: "none",
    fontSize: "11px",
    color: "#000000",
    backgroundColor: "transparent",
    minWidth: 0,
  },
  td: {
    padding: "14px 16px",
    borderBottom: "1px solid #e2e8f0",
    verticalAlign: "middle",
    overflow: "hidden",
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
  fontSize: "13px",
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
    color: MJM_BLUE,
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
  gap: "12px",
  padding: "12px 16px",
  borderTop: "1px solid #e2e8f0",
  backgroundColor: "#ffffff",
  position: "relative",
  flexShrink: 0,
  width: "100%",
  boxSizing: "border-box",
},
  selectRows: {
    padding: "6px 10px",
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    color: "#334155",
    fontSize: "11px",
    fontWeight: "600",
    outline: "none",
    cursor: "pointer",
  },
paginationFlex: {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  flexShrink: 0,
},
  btnPageNew: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "32px",
    height: "32px",
    borderRadius: "6px",
    border: "none",
    backgroundColor: "#ffffff",
    cursor: "pointer",
    boxShadow: "0 1px 2px rgb(0 0 0 / 0.05)",
  },
  pageInfoWrapper: {
    fontSize: "10px",
    fontWeight: "700",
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
  },
  modalDetail: {
    backgroundColor: "white",
    padding: "24px",
    borderRadius: "16px",
    width: "740px",
    maxWidth: "92vw",
    height: "900px",
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 25px 50px -12px rgb(0 0 0 / 0.25)",
    overflow: "hidden",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottom: "1px solid #e2e8f0",
    paddingBottom: "14px",
    gap: "12px",
    flexShrink: 0,
  },
  modalHeaderTitle: {
    margin: 0,
    color: MJM_BLUE,
    fontWeight: "700",
    fontSize: "16px",
  },
  modalBodyScrollable: {
    flex: 1,
    overflowY: "auto",
    marginTop: "14px",
    paddingRight: "4px",
  },
  sectionTitle: {
    fontSize: "12px",
    color: MJM_BLUE,
    display: "block",
    marginBottom: "6px",
  },
  descBox: {
    backgroundColor: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    padding: "12px",
    fontSize: "13px",
    color: "#1e293b",
    lineHeight: "1.5",
  },
  btnClose: {
    background: "none",
    border: "none",
    fontSize: "20px",
    cursor: "pointer",
    color: "#94a3b8",
  },
  infoRowGrid: {
    display: "flex",
    flexDirection: "row",
    padding: "10px 0",
    borderBottom: "1px solid #f1f5f9",
    fontSize: "13px",
    alignItems: "center",
  },
  infoLabel: {
    width: "120px",
    flexShrink: 0,
    fontWeight: "700",
    color: "#475569",
  },
  infoValue: {
    color: "#1e293b",
    fontWeight: "500",
    wordBreak: "break-word",
    whiteSpace: "normal",
  },
  filterLabel: {
    fontSize: "10px",
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    display: "block",
    marginBottom: "4px",
  },
  inputDate: {
    padding: "6px 8px",
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    fontSize: "11px",
    color: "#1e293b",
    backgroundColor: "#ffffff",
    outline: "none",
  },
  btnClearInputMini: {
    background: "none",
    border: "none",
    color: "#94a3b8",
    cursor: "pointer",
    fontSize: "11px",
    padding: "0 2px",
  },
  btnClearFilters: {
    padding: "8px 12px",
    backgroundColor: "#ef4444",
    color: "white",
    border: "none",
    borderRadius: "6px",
    fontSize: "11px",
    fontWeight: "600",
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
    fontSize: "11px",
    fontWeight: "600",
    color: "#334155",
    minWidth: "230px",
    maxWidth: "260px",
  },
  dropdownMenu: {
    position: "absolute",
    top: "calc(100% + 4px)",
    right: 0,
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
    zIndex: 100,
    width: "280px",
    padding: "8px",
  },
  dropdownSearchBox: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    border: "1px solid #cbd5e1",
    borderRadius: "6px",
    padding: "5px 8px",
    backgroundColor: "#f8fafc",
    marginBottom: "8px",
  },
  dropdownSearchInput: {
    flex: 1,
    border: "none",
    outline: "none",
    fontSize: "11px",
    color: "#000000",
    backgroundColor: "transparent",
    minWidth: 0,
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
    fontSize: "10px",
    fontWeight: "bold",
    cursor: "pointer",
  },
  dropdownListScroll: {
    maxHeight: "170px",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  dropdownCheckboxItem: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "4px 6px",
    borderRadius: "4px",
    cursor: "pointer",
  },
};