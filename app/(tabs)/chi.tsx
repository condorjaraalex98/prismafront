import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://192.168.100.24:3000";

const AZUL_DARK = "#013663";
const AZUL_MAIN = "#024885";
const AZUL_BRIGHT = "#0369a1";
const AZUL_SOFT_BG = "#e8f5fd";

export interface OcurrenciaRegistro {
  id_ocurrencia: number | string;
  fecha_reporte?: string;
  fecha_evento?: string;
  turno?: string;
  turnr?: string;
  turnrm?: string;
  persona_nombre_completo?: string;
  persona_dni?: string;
  origen_descripcion?: string;
  tipo_patrullaje_nombre?: string;
  modalidad_nombre?: string;
  subtipo_patrimonio?: string | null;
  hora_alerta?: string;
  hora_llegada?: string;
  hora_repliegue?: string;
  nombre_lugar?: string;
  codigo_cuadrante?: string | null;
  via_nombre?: string;
  label?: string;
  referencia?: string;
  ocurrencia_descripcion?: string;
  codigo_seguimiento?: string;
  unidad_encargada?: string;
  nombre_informante?: string;
  numero_telefono?: number | string;
  pnp_nombre_completo?: string;
  pnp_completo?: string;
  vehiculos?: string[] | string;
  placa_con_tipo?: string;
  camaras?: string[] | string;
  entidades?: any[] | string;
  entidades_json?: any[] | string;
  fotos?: any[];
  lista_fotos?: any[];
  fotos_json?: any;
  total_fotos?: number;
  estado?: string;
}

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

const obtenerUrlFoto = (foto: any): string => {
  if (!foto) return "";
  if (typeof foto === "string") return foto.trim();
  return String(foto?.url_imagen || foto?.url || "").trim();
};

const extraerFotos = (item: any): string[] => {
  if (!item) return [];
  let fotosArray: any[] = [];
  try {
    const raw = item.fotos_json ?? item.lista_fotos ?? item.fotos;
    if (Array.isArray(raw)) {
      fotosArray = raw;
    } else if (typeof raw === "string" && raw.trim()) {
      const parsed = JSON.parse(raw);
      fotosArray = Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    fotosArray = Array.isArray(item.fotos) ? item.fotos : [];
  }

  return fotosArray
    .map((f) => obtenerUrlFoto(f))
    .filter((u) => u && u !== "null" && esUrlSegura(u));
};

const parseListaTexto = (raw: any): string[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) =>
        typeof item === "string"
          ? item
          : item?.nombre_entidad || item?.nombre_camara || item?.label || ""
      )
      .map((s) => String(s).trim())
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseListaTexto(parsed);
      } catch {
        // continúa a split por coma
      }
    }
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const formatearFechaRegistro = (fechaRep?: string, fechaEvt?: string) => {
  const obj = parseFechaPeru(fechaRep || fechaEvt);
  if (!obj) return fechaRep || fechaEvt || "S/F";
  const diaSemana = obj
    .toLocaleDateString("es-PE", { weekday: "short" })
    .replace(".", "")
    .toLowerCase();
  const fecha = obj.toLocaleDateString("es-PE");
  const hora = obj.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${diaSemana} ${fecha} - ${hora}`;
};

const formatearFechaConDia = (fechaStr?: string) => {
  if (!fechaStr) return "S/F";
  const obj = parseFechaPeru(fechaStr);
  if (!obj) return fechaStr;
  const diaSemana = obj
    .toLocaleDateString("es-PE", { weekday: "short" })
    .replace(".", "")
    .toLowerCase();
  return `${diaSemana} ${obj.toLocaleDateString("es-PE")}`;
};

const obtenerEstiloTurno = (turnoRaw?: string) => {
  const t = String(turnoRaw || "").trim().toUpperCase();
  if (t === "M" || t.includes("MAÑANA")) {
    return {
      backgroundColor: "#fef3c7",
      borderLeftColor: "#d97706",
      color: "#92400e",
    };
  }
  if (t === "T" || t.includes("TARDE")) {
    return {
      backgroundColor: "#e0f2fe",
      borderLeftColor: AZUL_BRIGHT,
      color: AZUL_DARK,
    };
  }
  if (t === "N" || t.includes("NOCHE")) {
    return {
      backgroundColor: "#dbeafe",
      borderLeftColor: AZUL_MAIN,
      color: AZUL_DARK,
    };
  }
  return {
    backgroundColor: "#f8fafc",
    borderLeftColor: AZUL_MAIN,
    color: "#334155",
  };
};

export default function TablaAzul12HorasScreen() {
  const isWeb = Platform.OS === "web";
  const { width: screenWidth } = useWindowDimensions();

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reportesCompletos, setReportesCompletos] = useState<
    OcurrenciaRegistro[]
  >([]);
  const [paginaActual, setPaginaActual] = useState(1);
  const [registrosPorPagina, setRegistrosPorPagina] = useState(25);
  const [totalRegistrosBD, setTotalRegistrosBD] = useState(0);
  const [detalleSeleccionado, setDetalleSeleccionado] =
    useState<OcurrenciaRegistro | null>(null);

  const isMountedRef = useRef(true);
  const listAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      listAbortRef.current?.abort();
    };
  }, []);

  const fetchOcurrencias12Horas = useCallback(
    async (esRefresh = false) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      const timer = setTimeout(() => controller.abort(), 20000);

      if (esRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const url = `${API_URL}/ocurrencias/listar/tablasipcop-avanzado?page=${paginaActual}&limit=${registrosPorPagina}`;
        const response = await fetch(url, { signal: controller.signal });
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
        console.error("Error al obtener registros de 12 horas:", error);
        if (isMountedRef.current) {
          setReportesCompletos([]);
          setTotalRegistrosBD(0);
        }
      } finally {
        clearTimeout(timer);
        if (listAbortRef.current === controller && isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [paginaActual, registrosPorPagina]
  );

  useEffect(() => {
    fetchOcurrencias12Horas(false);
  }, [fetchOcurrencias12Horas]);

  const totalPaginas = useMemo(() => {
    const paginas = Math.ceil(totalRegistrosBD / registrosPorPagina);
    return paginas > 0 ? paginas : 1;
  }, [totalRegistrosBD, registrosPorPagina]);

  const abrirFoto = async (url: string) => {
    if (!esUrlSegura(url)) return;
    try {
      await Linking.openURL(url);
    } catch (e) {
      console.error("Error al abrir imagen:", e);
    }
  };

  // Anchos móviles en proporción exacta para ocupar todo el ancho sin scroll horizontal
  const mobileColWidths = useMemo(() => {
    const usable = Math.max(300, screenWidth - 22);
    const num = Math.round(usable * 0.12);
    const cuadrante = Math.round(usable * 0.19);
    const fecha = Math.round(usable * 0.21);
    const hora = Math.round(usable * 0.14);
    const ubicacion = Math.max(90, usable - (num + cuadrante + fecha + hora));
    return { num, cuadrante, fecha, hora, ubicacion };
  }, [screenWidth]);

  const renderCuerpoTabla = () => {
    if (loading && !refreshing) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={AZUL_MAIN} />
          <Text style={styles.loadingText}>
            Cargando registros del periodo... Por favor espere.
          </Text>
        </View>
      );
    }

    if (reportesCompletos.length === 0) {
      return (
        <View style={styles.centerBox}>
          <Text style={styles.emptyText}>No se encontraron registros.</Text>
        </View>
      );
    }

    return reportesCompletos.map((item, index) => {
      const vehiculosLista = parseListaTexto(item.vehiculos);
      const vehiculosTexto =
        vehiculosLista.length > 0
          ? vehiculosLista.join(", ")
          : item.placa_con_tipo || "";
      const estiloTurno = obtenerEstiloTurno(item.turno);
      const fotosLista = extraerFotos(item);
      const totalFotos =
        fotosLista.length > 0
          ? fotosLista.length
          : Number(item.total_fotos || 0);

      const modUpper = String(item.modalidad_nombre || "").toUpperCase();
      const modBg = modUpper.includes("CUADERNO")
        ? "#dc2626"
        : modUpper.includes("TÁCTICO") || modUpper.includes("TACTICO")
          ? AZUL_MAIN
          : modUpper.includes("PROTECCIÓN ESCOLAR") ||
              modUpper.includes("PROTECCION ESCOLAR")
            ? "#eab308"
            : "#e0f2fe";
      const modColor =
        modUpper.includes("PROTECCIÓN ESCOLAR") ||
        modUpper.includes("PROTECCION ESCOLAR")
          ? "#1e293b"
          : modUpper.includes("CUADERNO") ||
              modUpper.includes("TÁCTICO") ||
              modUpper.includes("TACTICO")
            ? "#FFFFFF"
            : AZUL_DARK;

      // VISTA MÓVIL: N° | CUADRANTE PNP | FECHA | HORA | UBICACIÓN
      if (!isWeb) {
        return (
          <Pressable
            key={String(item.id_ocurrencia)}
            onPress={() => setDetalleSeleccionado(item)}
            style={({ pressed }) => [
              styles.tr,
              index % 2 === 1 && styles.trAltBlue,
              pressed && styles.trPressedBlue,
            ]}
          >
            <View style={[styles.td, { width: mobileColWidths.num }]}>
              <Text style={styles.txtBoldCenter} numberOfLines={1}>
                #{item.id_ocurrencia}
              </Text>
            </View>

            <View
              style={[
                styles.td,
                styles.tdCuadranteBlue,
                { width: mobileColWidths.cuadrante },
              ]}
            >
              <Text style={styles.txtCuadranteBlue} numberOfLines={2}>
                {item.codigo_cuadrante || "---"}
              </Text>
            </View>

            <View
              style={[
                styles.td,
                styles.tdBlueTint,
                { width: mobileColWidths.fecha },
              ]}
            >
              <Text style={styles.txtBoldCenter} numberOfLines={2}>
                {formatearFechaConDia(item.fecha_evento)}
              </Text>
            </View>

            <View
              style={[
                styles.td,
                styles.tdBlueTint,
                { width: mobileColWidths.hora },
              ]}
            >
              <Text style={styles.txtBoldCenter} numberOfLines={1}>
                {item.hora_llegada
                  ? String(item.hora_llegada).slice(0, 5)
                  : "S/H"}
              </Text>
            </View>

            <View
              style={[
                styles.td,
                styles.tdBlueTint,
                { width: mobileColWidths.ubicacion, borderRightWidth: 0 },
              ]}
            >
              <Text style={styles.txtMain} numberOfLines={2}>
                {item.nombre_lugar || "---"}
              </Text>
              <Text style={styles.txtRefBlue} numberOfLines={2}>
                Ref: {item.referencia || "Sin referencia"}
              </Text>
            </View>
          </Pressable>
        );
      }

      // VISTA WEB: TODO EL ANCHO CON COLUMNAS COMPLETAS
      return (
        <Pressable
          key={String(item.id_ocurrencia)}
          onPress={() => setDetalleSeleccionado(item)}
          style={({ pressed }) => [
            styles.tr,
            index % 2 === 1 && styles.trAltBlue,
            pressed && styles.trPressedBlue,
          ]}
        >
          <View style={[styles.td, styles.webColNum]}>
            <Text style={styles.txtBoldCenter} numberOfLines={1}>
              #{item.id_ocurrencia}
            </Text>
          </View>

          <View style={[styles.td, styles.webColFechaReg]}>
            <Text style={styles.txtMain} numberOfLines={2}>
              {formatearFechaRegistro(item.fecha_reporte, item.fecha_evento)}
            </Text>
          </View>

          <View
            style={[
              styles.td,
              styles.webColTur,
              {
                backgroundColor: estiloTurno.backgroundColor,
                borderLeftWidth: 3,
                borderLeftColor: estiloTurno.borderLeftColor,
              },
            ]}
          >
            <Text
              style={[styles.txtBoldCenter, { color: estiloTurno.color }]}
              numberOfLines={1}
            >
              {item.turno || "---"}
            </Text>
          </View>

          <View style={[styles.td, styles.webColPersonal]}>
            <Text style={styles.txtMain} numberOfLines={2}>
              {item.persona_nombre_completo || "---"}
            </Text>
          </View>

          <View style={[styles.td, styles.webColOrigen]}>
            <Text style={styles.txtOrigenSmall} numberOfLines={1}>
              {item.tipo_patrullaje_nombre || "---"}
            </Text>
            <Text style={styles.txtOrigenBlue} numberOfLines={2}>
              {item.origen_descripcion || "---"}
            </Text>
            {vehiculosTexto && vehiculosTexto !== "Sin dato" ? (
              <Text style={styles.txtOrigenSub} numberOfLines={2}>
                {vehiculosTexto}
              </Text>
            ) : null}
          </View>

          <View style={[styles.td, styles.webColModalidad]}>
            <View style={[styles.badgeMod, { backgroundColor: modBg }]}>
              <Text
                style={[styles.badgeModText, { color: modColor }]}
                numberOfLines={3}
              >
                {item.modalidad_nombre || "---"}
              </Text>
            </View>
          </View>

          <View
            style={[styles.td, styles.webColCuadrante, styles.tdCuadranteBlue]}
          >
            <Text style={styles.txtCuadranteBlue} numberOfLines={2}>
              {item.codigo_cuadrante || "---"}
            </Text>
          </View>

          <View style={[styles.td, styles.webColFecha, styles.tdBlueTint]}>
            <Text style={styles.txtBoldCenter} numberOfLines={2}>
              {formatearFechaConDia(item.fecha_evento)}
            </Text>
          </View>

          <View style={[styles.td, styles.webColHora, styles.tdBlueTint]}>
            <Text style={styles.txtBoldCenter} numberOfLines={1}>
              {item.hora_llegada
                ? String(item.hora_llegada).slice(0, 5)
                : "S/H"}
            </Text>
          </View>

          <View style={[styles.td, styles.webColUbicacion, styles.tdBlueTint]}>
            <Text style={styles.txtMain} numberOfLines={2}>
              {item.nombre_lugar || "---"}
            </Text>
            <Text style={styles.txtRefBlue} numberOfLines={2}>
              Ref: {item.referencia || "Sin referencia"}
            </Text>
          </View>

          <View
            style={[styles.td, styles.webColFotos, { borderRightWidth: 0 }]}
          >
            {totalFotos > 0 ? (
              <View style={styles.fotoChipBlue}>
                <Text style={styles.fotoChipBlueText}>📷 {totalFotos}</Text>
              </View>
            ) : (
              <Text style={styles.txtMutedCenter}>0</Text>
            )}
          </View>
        </Pressable>
      );
    });
  };

  return (
    <View style={[styles.container, isWeb && styles.containerWeb]}>
      {/* CABECERA AZUL */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <View style={styles.badgeAzulTop}>
            <Ionicons name="time-outline" size={13} color="#FFFFFF" />
            <Text style={styles.badgeAzulTopText}>
              REGISTROS GENERALES · ÚLTIMAS 12 HORAS
            </Text>
          </View>
          <Text style={styles.topTitle}>
            Ocurrencias (12h): {totalRegistrosBD} registros
          </Text>
        </View>

        <Pressable
          onPress={() => fetchOcurrencias12Horas(true)}
          disabled={loading || refreshing}
          style={({ pressed }) => [
            styles.btnRefresh,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Ionicons name="refresh" size={16} color="#FFFFFF" />
          <Text style={styles.btnRefreshText}>Actualizar</Text>
        </Pressable>
      </View>

      {/* TABLA CARD AZUL */}
      <View style={[styles.tableCard, isWeb && styles.tableCardWeb]}>
        {isWeb ? (
          <View style={styles.webTableFullWidth}>
            <View style={styles.thead}>
              <Text style={[styles.th, styles.webColNum]}>N°</Text>
              <Text style={[styles.th, styles.webColFechaReg]}>
                FECHA REGISTRO
              </Text>
              <Text style={[styles.th, styles.webColTur]}>TUR.</Text>
              <Text style={[styles.th, styles.webColPersonal]}>PERSONAL</Text>
              <Text style={[styles.th, styles.webColOrigen]}>ORIGEN</Text>
              <Text style={[styles.th, styles.webColModalidad]}>MODALIDAD</Text>
              <Text style={[styles.th, styles.webColCuadrante]}>
                CUADRANTE PNP
              </Text>
              <Text style={[styles.th, styles.webColFecha]}>FECHA</Text>
              <Text style={[styles.th, styles.webColHora]}>HORA</Text>
              <Text style={[styles.th, styles.webColUbicacion]}>UBICACIÓN</Text>
              <Text
                style={[styles.th, styles.webColFotos, { borderRightWidth: 0 }]}
              >
                FOTOS
              </Text>
            </View>

            <ScrollView
              style={styles.tbodyScroll}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => fetchOcurrencias12Horas(true)}
                  colors={[AZUL_MAIN]}
                  tintColor={AZUL_MAIN}
                />
              }
            >
              {renderCuerpoTabla()}
            </ScrollView>
          </View>
        ) : (
          <View style={styles.mobileTableFullWidth}>
            <View style={styles.thead}>
              <Text style={[styles.th, { width: mobileColWidths.num }]}>
                N°
              </Text>
              <Text style={[styles.th, { width: mobileColWidths.cuadrante }]}>
                CUADRANTE PNP
              </Text>
              <Text style={[styles.th, { width: mobileColWidths.fecha }]}>
                FECHA
              </Text>
              <Text style={[styles.th, { width: mobileColWidths.hora }]}>
                HORA
              </Text>
              <Text
                style={[
                  styles.th,
                  { width: mobileColWidths.ubicacion, borderRightWidth: 0 },
                ]}
              >
                UBICACIÓN
              </Text>
            </View>

            <ScrollView
              style={styles.tbodyScroll}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => fetchOcurrencias12Horas(true)}
                  colors={[AZUL_MAIN]}
                  tintColor={AZUL_MAIN}
                />
              }
            >
              {renderCuerpoTabla()}
            </ScrollView>
          </View>
        )}

        {/* PAGINACIÓN */}
        <View style={styles.footer}>
          <View style={styles.limitRow}>
            <Text style={styles.footerLabel}>Mostrar:</Text>
            {[10, 25, 50].map((val) => {
              const selected = registrosPorPagina === val;
              return (
                <Pressable
                  key={val}
                  onPress={() => {
                    setRegistrosPorPagina(val > 50 ? 50 : val);
                    setPaginaActual(1);
                  }}
                  style={[
                    styles.limitChip,
                    selected && styles.limitChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.limitChipText,
                      selected && styles.limitChipTextSelected,
                    ]}
                  >
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.paginationRow}>
            <Pressable
              disabled={paginaActual === 1}
              onPress={() => setPaginaActual((p) => Math.max(p - 1, 1))}
              style={[
                styles.pageBtn,
                paginaActual === 1 && styles.pageBtnDisabled,
              ]}
            >
              <Ionicons
                name="chevron-back"
                size={15}
                color={paginaActual === 1 ? "#cbd5e1" : "#334155"}
              />
            </Pressable>

            <Text style={styles.pageText}>
              Página {paginaActual} de {totalPaginas}
            </Text>

            <Pressable
              disabled={paginaActual >= totalPaginas}
              onPress={() =>
                setPaginaActual((p) => Math.min(p + 1, totalPaginas))
              }
              style={[
                styles.pageBtn,
                paginaActual >= totalPaginas && styles.pageBtnDisabled,
              ]}
            >
              <Ionicons
                name="chevron-forward"
                size={15}
                color={paginaActual >= totalPaginas ? "#cbd5e1" : "#334155"}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* MODAL DETALLE (SOLO LECTURA - CIERRA AL TOCAR FUERA) */}
      <Modal
        visible={Boolean(detalleSeleccionado)}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setDetalleSeleccionado(null)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setDetalleSeleccionado(null)}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                N° de Ocurrencia:{" "}
                {detalleSeleccionado?.codigo_seguimiento
                  ? `${detalleSeleccionado.codigo_seguimiento}-GSC-SGS`
                  : "---"}
              </Text>
              <Pressable
                onPress={() => setDetalleSeleccionado(null)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </Pressable>
            </View>

            {detalleSeleccionado && (
              <ScrollView
                style={styles.modalBody}
                contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
              >
                {/* DATOS GENERALES */}
                <View style={styles.detailCard}>
                  <Text style={styles.detailHeaderTitle}>
                    {detalleSeleccionado.modalidad_nombre || "---"}
                  </Text>

                  <InfoRow
                    label="Datos Personales:"
                    value={detalleSeleccionado.persona_nombre_completo || "---"}
                  />
                  <InfoRow
                    label="Origen:"
                    value={`${detalleSeleccionado.origen_descripcion || "---"} (${
                      detalleSeleccionado.tipo_patrullaje_nombre || "---"
                    })`}
                  />
                  <InfoRow
                    label="Unidad Vehicular:"
                    value={(() => {
                      const lista = parseListaTexto(
                        detalleSeleccionado.vehiculos
                      );
                      if (lista.length > 0) return lista.join(", ");
                      return detalleSeleccionado.placa_con_tipo || "---";
                    })()}
                  />
                  <InfoRow
                    label="Personal PNP:"
                    value={
                      detalleSeleccionado.pnp_nombre_completo ||
                      detalleSeleccionado.pnp_completo ||
                      "---"
                    }
                  />

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Cámara(s):</Text>
                    <View style={{ flex: 1 }}>
                      {(() => {
                        const listaCamaras = parseListaTexto(
                          detalleSeleccionado.camaras
                        );
                        if (listaCamaras.length === 0) {
                          return <Text style={styles.infoValue}>---</Text>;
                        }
                        return listaCamaras.map((cam, idx) => (
                          <Text key={idx} style={styles.listItemText}>
                            {idx + 1}. {cam}
                          </Text>
                        ));
                      })()}
                    </View>
                  </View>
                </View>

                {/* UBICACIÓN Y TEMPORALIDAD */}
                <View style={styles.detailCard}>
                  <Text style={styles.detailSectionTitle}>
                    Ubicación y temporalidad:
                  </Text>
                  <InfoRow
                    label="Fecha Evento:"
                    value={
                      detalleSeleccionado.fecha_evento
                        ? formatearFechaConDia(detalleSeleccionado.fecha_evento)
                        : "S/F"
                    }
                  />

                  <View style={styles.horasRow}>
                    <View style={styles.horaCol}>
                      <Text style={styles.horaLabel}>Hora Alerta:</Text>
                      <Text style={styles.infoValue}>
                        {detalleSeleccionado.hora_alerta
                          ? String(detalleSeleccionado.hora_alerta).substring(
                              0,
                              5
                            )
                          : "S/H"}
                      </Text>
                    </View>
                    <View style={[styles.horaCol, styles.horaColBorder]}>
                      <Text style={styles.horaLabel}>Hora Llegada:</Text>
                      <Text style={styles.infoValue}>
                        {detalleSeleccionado.hora_llegada
                          ? String(detalleSeleccionado.hora_llegada).substring(
                              0,
                              5
                            )
                          : "S/H"}
                      </Text>
                    </View>
                    <View style={styles.horaCol}>
                      <Text style={styles.horaLabel}>Hora Repliegue:</Text>
                      <Text style={styles.infoValue}>
                        {detalleSeleccionado.hora_repliegue
                          ? String(
                              detalleSeleccionado.hora_repliegue
                            ).substring(0, 5)
                          : "S/H"}
                      </Text>
                    </View>
                  </View>

                  <InfoRow
                    label="Cuadrante PNP:"
                    value={detalleSeleccionado.codigo_cuadrante || "---"}
                  />

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Ubicación:</Text>
                    <Text style={styles.infoValue}>
                      {detalleSeleccionado.nombre_lugar || "---"}
                      <Text style={styles.refMuted}>
                        {" "}
                        (Ref:{" "}
                        {detalleSeleccionado.referencia || "Sin referencia"})
                      </Text>
                    </Text>
                  </View>
                </View>

                {/* CONTACTO Y DERIVACIÓN */}
                <View style={styles.detailCard}>
                  <Text style={styles.detailSectionTitle}>
                    Contacto y derivación:
                  </Text>
                  <InfoRow
                    label="Contribuyente:"
                    value={`${
                      detalleSeleccionado.nombre_informante || "-"
                    } - ${detalleSeleccionado.numero_telefono ?? ""}`}
                  />

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Derivado:</Text>
                    <View style={{ flex: 1 }}>
                      {(() => {
                        const rawEntidades =
                          detalleSeleccionado.entidades ??
                          detalleSeleccionado.entidades_json;
                        const nombres = parseListaTexto(rawEntidades);

                        if (nombres.length > 0) {
                          return nombres.map((ent, idx) => (
                            <Text key={idx} style={styles.listItemText}>
                              {idx + 1}. {ent}
                            </Text>
                          ));
                        }

                        return (
                          <Text style={styles.infoValue}>
                            {detalleSeleccionado.unidad_encargada ||
                              "SERENAZGO"}
                          </Text>
                        );
                      })()}
                    </View>
                  </View>
                </View>

                {/* EVIDENCIAS ADJUNTAS */}
                {(() => {
                  const fotosArray = extraerFotos(detalleSeleccionado);
                  if (fotosArray.length === 0) return null;

                  return (
                    <View style={styles.detailCard}>
                      <Text style={styles.detailSectionTitle}>
                        Evidencias Adjuntas ({fotosArray.length}):
                      </Text>
                      <View style={styles.fotosGrid}>
                        {fotosArray.map((urlFoto, idx) => (
                          <Pressable
                            key={idx}
                            onPress={() => abrirFoto(urlFoto)}
                            style={styles.fotoCard}
                          >
                            <Image
                              source={{ uri: urlFoto }}
                              style={styles.fotoThumb}
                              resizeMode="cover"
                            />
                            <Text style={styles.fotoBtnText}>
                              📷 Ver Foto {idx + 1}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  );
                })()}

                {/* DESCRIPCIÓN / SUCESO */}
                <View style={styles.detailCard}>
                  <Text style={styles.detailSectionTitle}>
                    Descripción / Suceso:
                  </Text>
                  <View style={styles.descBox}>
                    <Text style={styles.descText}>
                      {detalleSeleccionado.ocurrencia_descripcion ||
                        "Sin descripción detallada."}
                    </Text>
                  </View>
                </View>
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0f9ff",
    padding: 10,
  },
  containerWeb: {
    padding: 16,
    width: "100%",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    gap: 10,
  },
  badgeAzulTop: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: AZUL_BRIGHT,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  badgeAzulTopText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  topTitle: {
    color: AZUL_MAIN,
    fontSize: 17,
    fontWeight: "700",
  },
  btnRefresh: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AZUL_MAIN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  btnRefreshText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  tableCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#bae6fd",
    overflow: "hidden",
  },
  tableCardWeb: {
    width: "100%",
  },
  webTableFullWidth: {
    flex: 1,
    width: "100%",
  },
  mobileTableFullWidth: {
    flex: 1,
    width: "100%",
  },
  thead: {
    flexDirection: "row",
    width: "100%",
    backgroundColor: AZUL_MAIN,
    borderBottomWidth: 2,
    borderBottomColor: AZUL_DARK,
  },
  th: {
    paddingVertical: 11,
    paddingHorizontal: 5,
    fontSize: 10,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
    borderRightWidth: 1,
    borderRightColor: "#7dd3fc",
  },
  tbodyScroll: {
    flex: 1,
    width: "100%",
  },
  tr: {
    flexDirection: "row",
    width: "100%",
    borderBottomWidth: 1,
    borderBottomColor: "#e0f2fe",
    backgroundColor: "#FFFFFF",
    minHeight: 54,
  },
  trAltBlue: {
    backgroundColor: "#f8fcff",
  },
  trPressedBlue: {
    backgroundColor: "#e0f2fe",
  },
  td: {
    paddingVertical: 8,
    paddingHorizontal: 5,
    justifyContent: "center",
    borderRightWidth: 1,
    borderRightColor: "#e0f2fe",
  },
  tdCuadranteBlue: {
    backgroundColor: "#f0f9ff",
  },
  tdBlueTint: {
    backgroundColor: AZUL_SOFT_BG,
    borderLeftWidth: 2,
    borderLeftColor: AZUL_MAIN,
  },
  // Anchos porcentuales para WEB en todo el ancho (suman 100%)
  webColNum: { width: "5%" },
  webColFechaReg: { width: "11%" },
  webColTur: { width: "4%" },
  webColPersonal: { width: "13%" },
  webColOrigen: { width: "12%" },
  webColModalidad: { width: "15%" },
  webColCuadrante: { width: "9%" },
  webColFecha: { width: "8%" },
  webColHora: { width: "5%" },
  webColUbicacion: { width: "18%" },
  webColFotos: { width: "6%" },
  txtBoldCenter: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1e293b",
    textAlign: "center",
  },
  txtCuadranteBlue: {
    fontSize: 11,
    fontWeight: "700",
    color: AZUL_DARK,
    textAlign: "center",
  },
  txtMain: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1e293b",
  },
  txtOrigenSmall: {
    fontSize: 10,
    fontWeight: "600",
    color: "#475569",
  },
  txtOrigenBlue: {
    fontSize: 11,
    fontWeight: "700",
    color: AZUL_MAIN,
    marginTop: 1,
  },
  txtOrigenSub: {
    fontSize: 10,
    fontWeight: "600",
    color: AZUL_DARK,
    marginTop: 1,
  },
  badgeMod: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  badgeModText: {
    fontSize: 10,
    fontWeight: "700",
  },
  txtRefBlue: {
    fontSize: 10,
    color: AZUL_BRIGHT,
    marginTop: 2,
  },
  fotoChipBlue: {
    alignSelf: "center",
    backgroundColor: "#e0f2fe",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  fotoChipBlueText: {
    color: AZUL_DARK,
    fontSize: 10,
    fontWeight: "700",
  },
  txtMutedCenter: {
    color: "#94a3b8",
    fontSize: 11,
    textAlign: "center",
  },
  centerBox: {
    padding: 36,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  loadingText: {
    color: AZUL_MAIN,
    fontWeight: "600",
    fontSize: 13,
    textAlign: "center",
  },
  emptyText: {
    color: "#64748b",
    fontSize: 13,
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: "#bae6fd",
    backgroundColor: "#FFFFFF",
  },
  limitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  footerLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  limitChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#7dd3fc",
    backgroundColor: "#FFFFFF",
  },
  limitChipSelected: {
    backgroundColor: AZUL_MAIN,
    borderColor: AZUL_MAIN,
  },
  limitChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  limitChipTextSelected: {
    color: "#FFFFFF",
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pageBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#7dd3fc",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  pageBtnDisabled: {
    opacity: 0.45,
  },
  pageText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
    minWidth: 92,
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 14,
  },
  modalCard: {
    width: "100%",
    maxWidth: 720,
    maxHeight: "88%",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#bae6fd",
    backgroundColor: AZUL_SOFT_BG,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: AZUL_MAIN,
    flex: 1,
    marginRight: 8,
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnText: {
    fontSize: 17,
    color: "#64748b",
    fontWeight: "700",
  },
  modalBody: {
    padding: 14,
  },
  detailCard: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 8,
    padding: 12,
  },
  detailHeaderTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: AZUL_MAIN,
    marginBottom: 8,
  },
  detailSectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: AZUL_BRIGHT,
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: "row",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    gap: 8,
  },
  infoLabel: {
    width: 118,
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  infoValue: {
    flex: 1,
    fontSize: 12,
    color: "#1e293b",
    fontWeight: "500",
  },
  listItemText: {
    fontSize: 12,
    color: "#1e293b",
    marginBottom: 2,
  },
  horasRow: {
    flexDirection: "row",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  horaCol: {
    flex: 1,
    alignItems: "center",
  },
  horaColBorder: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "#e2e8f0",
  },
  horaLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
    marginBottom: 2,
  },
  refMuted: {
    color: "#64748b",
    fontSize: 11,
  },
  fotosGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 4,
  },
  fotoCard: {
    width: 112,
    borderWidth: 1,
    borderColor: "#bae6fd",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  fotoThumb: {
    width: "100%",
    height: 84,
    backgroundColor: "#e0f2fe",
  },
  fotoBtnText: {
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontSize: 11,
    fontWeight: "700",
    color: AZUL_MAIN,
    textAlign: "center",
  },
  descBox: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    padding: 12,
  },
  descText: {
    fontSize: 13,
    color: "#1e293b",
    lineHeight: 19,
  },
});