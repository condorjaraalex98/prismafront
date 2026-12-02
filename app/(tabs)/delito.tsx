import { Ionicons } from "@expo/vector-icons";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://192.168.100.24:3000";

const PATRIMONIO_RED_DARK = "#991b1b";
const PATRIMONIO_RED = "#b91c1c";
const PATRIMONIO_RED_BRIGHT = "#dc2626";
const PATRIMONIO_SOFT_BG = "#fef2f2";

export interface OcurrenciaPatrimonio {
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
  total_fotos?: number;
  estado?: string;
  patrimonio_real?: string;
  arresto_ciudadano?: string;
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

export default function Patrimonios12HorasScreen() {
  const isWeb = Platform.OS === "web";
  const { width: screenWidth } = useWindowDimensions();

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reportesCompletos, setReportesCompletos] = useState<
    OcurrenciaPatrimonio[]
  >([]);
  const [paginaActual, setPaginaActual] = useState(1);
  const [registrosPorPagina, setRegistrosPorPagina] = useState(25);
  const [totalRegistrosBD, setTotalRegistrosBD] = useState(0);
  const [detalleSeleccionado, setDetalleSeleccionado] =
    useState<OcurrenciaPatrimonio | null>(null);

  const isMountedRef = useRef(true);
  const listAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      listAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isWeb || !detalleSeleccionado) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetalleSeleccionado(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isWeb, detalleSeleccionado]);

  const fetchPatrimonios12Horas = useCallback(
    async (esRefresh = false) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      const timer = setTimeout(() => controller.abort(), 20000);

      setErrorMsg(null);
      if (esRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const url = `${API_URL}/ocurrencias/listar/tablasipcop-avanzado?page=${paginaActual}&limit=${registrosPorPagina}&delito=robo_hurto`;
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();

        if (!isMountedRef.current || listAbortRef.current !== controller) return;

        if (json && json.success) {
          setReportesCompletos(Array.isArray(json.data) ? json.data : []);
          setTotalRegistrosBD(json.total || 0);
        } else {
          setReportesCompletos([]);
          setTotalRegistrosBD(0);
        }
      } catch (error: any) {
        if (error?.name === "AbortError") return;
        console.error("Error al obtener hechos patrimoniales (12h):", error);
        if (isMountedRef.current) {
          setReportesCompletos([]);
          setTotalRegistrosBD(0);
          setErrorMsg("No se pudo conectar con el servidor. Toca para reintentar.");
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
    fetchPatrimonios12Horas(false);
  }, [fetchPatrimonios12Horas]);

  const totalPaginas = useMemo(() => {
    const paginas = Math.ceil(totalRegistrosBD / registrosPorPagina);
    return paginas > 0 ? paginas : 1;
  }, [totalRegistrosBD, registrosPorPagina]);

  const mobileColWidths = useMemo(() => {
    const usable = Math.max(296, screenWidth - 22);
    const num = Math.round(usable * 0.12);
    const cuadrante = Math.round(usable * 0.19);
    const fecha = Math.round(usable * 0.21);
    const hora = Math.round(usable * 0.14);
    const ubicacion = Math.max(90, usable - (num + cuadrante + fecha + hora));
    return { num, cuadrante, fecha, hora, ubicacion };
  }, [screenWidth]);

  const renderFila = useCallback(
    ({ item, index }: { item: OcurrenciaPatrimonio; index: number }) => {
      const vehiculosLista = parseListaTexto(item.vehiculos);
      const vehiculosTexto =
        vehiculosLista.length > 0
          ? vehiculosLista.join(", ")
          : item.placa_con_tipo || "";

      const modUpper = String(item.modalidad_nombre || "").toUpperCase();
      const modBg = modUpper.includes("CUADERNO")
        ? "#991b1b"
        : modUpper.includes("TÁCTICO") || modUpper.includes("TACTICO")
          ? PATRIMONIO_RED
          : modUpper.includes("PROTECCIÓN ESCOLAR") ||
              modUpper.includes("PROTECCION ESCOLAR")
            ? "#eab308"
            : "#fee2e2";
      const modColor =
        modUpper.includes("PROTECCIÓN ESCOLAR") ||
        modUpper.includes("PROTECCION ESCOLAR")
          ? "#1e293b"
          : modUpper.includes("CUADERNO") ||
              modUpper.includes("TÁCTICO") ||
              modUpper.includes("TACTICO")
            ? "#FFFFFF"
            : PATRIMONIO_RED_DARK;

      if (!isWeb) {
        return (
          <Pressable
            onPress={() => setDetalleSeleccionado(item)}
            style={({ pressed }) => [
              styles.tr,
              index % 2 === 1 && styles.trAltRed,
              pressed && styles.trPressedRed,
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
                styles.tdCuadranteMobile,
                { width: mobileColWidths.cuadrante },
              ]}
            >
              <Text style={styles.txtCuadranteMobile} numberOfLines={2}>
                {item.codigo_cuadrante || "---"}
              </Text>
            </View>

            <View
              style={[
                styles.td,
                styles.tdRedTint,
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
                styles.tdRedTint,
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
                styles.tdRedTint,
                { width: mobileColWidths.ubicacion, borderRightWidth: 0 },
              ]}
            >
              <Text style={styles.txtMain} numberOfLines={2}>
                {item.nombre_lugar || "---"}
              </Text>
              <Text style={styles.txtRefRed} numberOfLines={2}>
                Ref: {item.referencia || "Sin referencia"}
              </Text>
            </View>
          </Pressable>
        );
      }

      return (
        <Pressable
          onPress={() => setDetalleSeleccionado(item)}
          style={({ pressed }) => [
            styles.tr,
            index % 2 === 1 && styles.trAltRed,
            pressed && styles.trPressedRed,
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

          <View style={[styles.td, styles.webColPersonal]}>
            <Text style={styles.txtMain} numberOfLines={2}>
              {item.persona_nombre_completo || "---"}
            </Text>
          </View>

          <View style={[styles.td, styles.webColOrigen]}>
            <Text style={styles.txtOrigenSmall} numberOfLines={1}>
              {item.tipo_patrullaje_nombre || "---"}
            </Text>
            <Text style={styles.txtOrigenRed} numberOfLines={2}>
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
            {item.subtipo_patrimonio ? (
              <Text style={styles.subtipoTag} numberOfLines={1}>
                {item.subtipo_patrimonio}
              </Text>
            ) : null}
          </View>

          <View
            style={[
              styles.td,
              styles.webColCuadrante,
              styles.tdCuadranteMobile,
            ]}
          >
            <Text style={styles.txtCuadranteMobile} numberOfLines={2}>
              {item.codigo_cuadrante || "---"}
            </Text>
          </View>

          <View style={[styles.td, styles.webColFecha, styles.tdRedTint]}>
            <Text style={styles.txtBoldCenter} numberOfLines={2}>
              {formatearFechaConDia(item.fecha_evento)}
            </Text>
          </View>

          <View style={[styles.td, styles.webColHora, styles.tdRedTint]}>
            <Text style={styles.txtBoldCenter} numberOfLines={1}>
              {item.hora_llegada
                ? String(item.hora_llegada).slice(0, 5)
                : "S/H"}
            </Text>
          </View>

          <View
            style={[
              styles.td,
              styles.webColUbicacion,
              styles.tdRedTint,
              { borderRightWidth: 0 },
            ]}
          >
            <Text style={styles.txtMain} numberOfLines={2}>
              {item.nombre_lugar || "---"}
            </Text>
            <Text style={styles.txtRefRed} numberOfLines={2}>
              Ref: {item.referencia || "Sin referencia"}
            </Text>
          </View>
        </Pressable>
      );
    },
    [isWeb, mobileColWidths]
  );

  return (
    <View style={[styles.container, isWeb && styles.containerWeb]}>
      {/* CABECERA ROJA PATRIMONIAL */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <View style={styles.badgeRojoTop}>
            <Ionicons name="shield-checkmark" size={13} color="#FFFFFF" />
            <Text style={styles.badgeRojoTopText}>
              HECHOS CONTRA EL PATRIMONIO · ÚLTIMAS 12 HORAS
            </Text>
          </View>
          <Text style={styles.topTitle}>{totalRegistrosBD} registros</Text>
        </View>

        <Pressable
          onPress={() => fetchPatrimonios12Horas(true)}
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

      {/* TABLA CARD ROJA */}
      <View style={[styles.tableCard, isWeb && styles.tableCardWeb]}>
        {isWeb ? (
          <View style={styles.thead}>
            <Text style={[styles.th, styles.webColNum]}>N°</Text>
            <Text style={[styles.th, styles.webColFechaReg]}>
              FECHA REGISTRO
            </Text>
            <Text style={[styles.th, styles.webColPersonal]}>PERSONAL</Text>
            <Text style={[styles.th, styles.webColOrigen]}>ORIGEN</Text>
            <Text style={[styles.th, styles.webColModalidad]}>MODALIDAD</Text>
            <Text style={[styles.th, styles.webColCuadrante]}>CUADRANTE</Text>
            <Text style={[styles.th, styles.webColFecha]}>FECHA</Text>
            <Text style={[styles.th, styles.webColHora]}>HORA</Text>
            <Text
              style={[
                styles.th,
                styles.webColUbicacion,
                { borderRightWidth: 0 },
              ]}
            >
              UBICACIÓN
            </Text>
          </View>
        ) : (
          <View style={styles.thead}>
            <Text style={[styles.th, { width: mobileColWidths.num }]}>N°</Text>
            <Text style={[styles.th, { width: mobileColWidths.cuadrante }]}>
              CUADRANTE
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
        )}

        {loading && !refreshing ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={PATRIMONIO_RED} />
            <Text style={styles.loadingText}>
              Cargando registros del periodo... Por favor espere.
            </Text>
          </View>
        ) : (
          <FlatList
            data={reportesCompletos}
            keyExtractor={(item, index) =>
              `${item.id_ocurrencia ?? "pat"}-${index}`
            }
            renderItem={renderFila}
            style={styles.tbodyScroll}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={!isWeb}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchPatrimonios12Horas(true)}
                colors={[PATRIMONIO_RED]}
                tintColor={PATRIMONIO_RED}
              />
            }
            ListEmptyComponent={
              <View style={styles.centerBox}>
                {errorMsg ? (
                  <Pressable onPress={() => fetchPatrimonios12Horas(false)}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.emptyText}>
                    No se encontraron registros.
                  </Text>
                )}
              </View>
            }
          />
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
                    setRegistrosPorPagina(val);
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

      {/* MODAL DETALLE (BACKDROP INDEPENDIENTE PARA SCROLL FLUIDO EN GAMA BAJA) */}
      <Modal
        visible={Boolean(detalleSeleccionado)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDetalleSeleccionado(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setDetalleSeleccionado(null)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                N° de Ocurrencia:{" "}
                {detalleSeleccionado?.codigo_seguimiento
                  ? `${detalleSeleccionado.codigo_seguimiento}-SGS-GSC`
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
                showsVerticalScrollIndicator={true}
              >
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
                    value={`${
                      detalleSeleccionado.origen_descripcion || "---"
                    } (${detalleSeleccionado.tipo_patrullaje_nombre || "---"})`}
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
          </View>
        </View>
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
    backgroundColor: "#fff5f5",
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
  badgeRojoTop: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: PATRIMONIO_RED_BRIGHT,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  badgeRojoTopText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  topTitle: {
    color: PATRIMONIO_RED_DARK,
    fontSize: 17,
    fontWeight: "700",
  },
  btnRefresh: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: PATRIMONIO_RED,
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
    borderColor: "#fecaca",
    overflow: "hidden",
  },
  tableCardWeb: {
    width: "100%",
  },
  thead: {
    flexDirection: "row",
    width: "100%",
    backgroundColor: PATRIMONIO_RED_DARK,
    borderBottomWidth: 2,
    borderBottomColor: "#7f1d1d",
  },
  th: {
    paddingVertical: 11,
    paddingHorizontal: 5,
    fontSize: 10,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
    borderRightWidth: 1,
    borderRightColor: "#fca5a5",
  },
  tbodyScroll: {
    flex: 1,
    width: "100%",
  },
  tr: {
    flexDirection: "row",
    width: "100%",
    borderBottomWidth: 1,
    borderBottomColor: "#fee2e2",
    backgroundColor: "#FFFFFF",
    minHeight: 54,
  },
  trAltRed: {
    backgroundColor: "#fffafa",
  },
  trPressedRed: {
    backgroundColor: "#fee2e2",
  },
  td: {
    paddingVertical: 8,
    paddingHorizontal: 5,
    justifyContent: "center",
    borderRightWidth: 1,
    borderRightColor: "#fee2e2",
  },
  tdCuadranteMobile: {
    backgroundColor: "#fff1f2",
  },
  tdRedTint: {
    backgroundColor: PATRIMONIO_SOFT_BG,
    borderLeftWidth: 2,
    borderLeftColor: PATRIMONIO_RED,
  },
  // Anchos porcentuales para WEB exactamente al 100%
  webColNum: { width: "5%" },
  webColFechaReg: { width: "11%" },
  webColPersonal: { width: "15%" },
  webColOrigen: { width: "12%" },
  webColModalidad: { width: "16%" },
  webColCuadrante: { width: "9%" },
  webColFecha: { width: "8%" },
  webColHora: { width: "5%" },
  webColUbicacion: { width: "19%" },
  txtBoldCenter: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1e293b",
    textAlign: "center",
  },
  txtCuadranteMobile: {
    fontSize: 11,
    fontWeight: "700",
    color: PATRIMONIO_RED_DARK,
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
  txtOrigenRed: {
    fontSize: 11,
    fontWeight: "700",
    color: PATRIMONIO_RED,
    marginTop: 1,
  },
  txtOrigenSub: {
    fontSize: 10,
    fontWeight: "600",
    color: PATRIMONIO_RED_DARK,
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
  subtipoTag: {
    fontSize: 10,
    fontWeight: "700",
    color: PATRIMONIO_RED_BRIGHT,
    marginTop: 3,
  },
  txtRefRed: {
    fontSize: 10,
    color: PATRIMONIO_RED,
    marginTop: 2,
  },
  centerBox: {
    padding: 36,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  loadingText: {
    color: PATRIMONIO_RED,
    fontWeight: "600",
    fontSize: 13,
    textAlign: "center",
  },
  emptyText: {
    color: "#64748b",
    fontSize: 13,
    fontWeight: "600",
  },
  errorText: {
    color: PATRIMONIO_RED,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: "#fecaca",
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
    borderColor: "#fca5a5",
    backgroundColor: "#FFFFFF",
  },
  limitChipSelected: {
    backgroundColor: PATRIMONIO_RED,
    borderColor: PATRIMONIO_RED,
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
    borderColor: "#fca5a5",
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
    borderBottomColor: "#fecaca",
    backgroundColor: PATRIMONIO_SOFT_BG,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: PATRIMONIO_RED_DARK,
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
    color: PATRIMONIO_RED_DARK,
    marginBottom: 8,
  },
  detailSectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: PATRIMONIO_RED,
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