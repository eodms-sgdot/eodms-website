import {
  Box,
  Typography,
  Table,
  TableBody,
  TableRow,
  TableCell,
  ButtonBase,
  Collapse,
  Link,
  Tooltip,
  IconButton,
  CircularProgress,
} from "@mui/material";
import type { OrderInfo } from "../services/IOrderService"; // Adjust path to match your folder structure
import DownloadIcon from "@mui/icons-material/Download";
import ReplayIcon from "@mui/icons-material/Replay";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import DeleteIcon from "@mui/icons-material/Delete";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import ScheduleIcon from "@mui/icons-material/Schedule";
import RefreshIcon from "@mui/icons-material/Refresh";
import { Fragment, useContext, useState } from "react";
import { AppContext } from "../AppContext";
import Blind from "./Blind";
import ItemThumbnail from "./ItemThumbnail";
import DetailsList from "./DetailsList";
import { visuallyHidden } from "../utils/visuallyHidden";

const LONG_WAIT_THRESHOLD_MS = 15 * 60 * 1000;

const getNextCheckDelay = (nextCheckAt: string | undefined): number | null => {
  if (!nextCheckAt) return null;
  const milliseconds = Date.parse(nextCheckAt) - Date.now();
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return null;
  return milliseconds;
};

interface DownloadPanelProps {
  open: boolean;
  onClose: () => void;
}

export default function DownloadPanel({
  open,
  onClose,
}: DownloadPanelProps) {

  const { language, orders, expireOrder, triggerNewOrder, refreshOrderStatus, clearOrderHistory, t } = useContext(AppContext)!;
  const { stacEndpoint, username } = useContext(AppContext)!;
  const [retrying, setRetrying] = useState<string | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [refreshingOrderIds, setRefreshingOrderIds] = useState<Set<string>>(() => new Set());
  const refreshableOrders = orders.filter(order => order.status === "Processing" || order.status === "Pending");

  const handleStatusRefresh = async (orderId: string) => {
    setRefreshingOrderIds(previous => new Set(previous).add(orderId));
    try {
      await refreshOrderStatus(orderId);
    } finally {
      setRefreshingOrderIds(previous => {
        const updated = new Set(previous);
        updated.delete(orderId);
        return updated;
      });
    }
  };

  const handleRefreshAllOrders = async () => {
    const orderIds = refreshableOrders.map(order => order.orderId);
    setRefreshingOrderIds(previous => new Set([...previous, ...orderIds]));
    try {
      for (const order of refreshableOrders) {
        await refreshOrderStatus(order.orderId);
      }
    } finally {
      setRefreshingOrderIds(previous => {
        const updated = new Set(previous);
        orderIds.forEach(orderId => updated.delete(orderId));
        return updated;
      });
    }
  };

  const handleRetry = async (order: OrderInfo, itemId: string, itemIndex: number) => {
    const key = `${order.orderId}:${itemIndex}`;
    setRetrying(key);
    try {
      const orderKey = order.orderKeys[itemIndex];
      await triggerNewOrder([itemId], orderKey ? [orderKey] : [], order.collection);
    } catch (e) {
      console.error("Order retry error:", e);
      alert(t("errorOrderSubmitFailed"));
    } finally {
      setRetrying(null);
    }
  };

  /**
   * Opens the download link if it hasn't expired, otherwise removes the order so it can be re-ordered.
   * Mirrors the download behaviour in ResultsPanel.
   */
  const handleDownload = (order: OrderInfo) => {
    if (order.downloadUrl) {
      const expiresStr = new URL(order.downloadUrl).searchParams.get("Expires");
      if (expiresStr && new Date() < new Date(parseInt(expiresStr) * 1000)) {
        window.open(order.downloadUrl, "_blank", "noopener,noreferrer");
        return;
      }
    }
    expireOrder(order.orderId);
  };

  function OrderStatusLabel({ order }: { order: OrderInfo }) {
    const nextCheckDelay = getNextCheckDelay(order.nextCheckAt);
    const isRestoring = order.serverStatus === "ItemsRestoring";
    const isLongWait = nextCheckDelay !== null && nextCheckDelay >= LONG_WAIT_THRESHOLD_MS;

    if ((isRestoring || isLongWait) && order.status !== "Available" && order.status !== "Failed") {
      return (
        <Typography component="span" variant="caption" sx={{
          display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 0.5,
          fontWeight: "bold", px: 1, py: 0.5, borderRadius: "4px",
          bgcolor: isRestoring ? "#d9edff" : "#fff0cc", color: isRestoring ? "#073b5c" : "#573b00",
        }}>
          {isRestoring ? <CloudDownloadIcon sx={{ fontSize: 14, flexShrink: 0 }} /> : <ScheduleIcon sx={{ fontSize: 14, flexShrink: 0 }} />}
          {isRestoring ? t("statusRestoring") : t("statusWaitingLong")}
        </Typography>
      );
    }

    switch (order.status) {
      case "Available":
        return order.downloadUrl ? null : (
            <Typography
              variant="caption"
              sx={{
                fontWeight: "bold",
                px: 1,
                py: 0.5,
                borderRadius: "4px",
                bgcolor: "#e8f5e9",
                color: "#1b5e20",
              }}
            >
              {t("statusAvailable")}
            </Typography>
        );

      case "Failed":
        return (
            <Tooltip
              describeChild
              title={
                order.error ||
                order.message ||
                t("errorUnknownProcessingFailure")
              }
              arrow
            >
              <Typography
                variant="caption"
                sx={{
                  cursor: "help",
                  fontWeight: "bold",
                  px: 1,
                  py: 0.5,
                  borderRadius: "4px",
                  bgcolor: "#ffebee",
                  color: "#b71c1c",
                }}
              >
                {t("statusFailed")} ⚠
              </Typography>
            </Tooltip>
        );

      case "Processing":
        return (
          <Typography
            variant="caption"
            sx={{
              fontWeight: "bold",
              px: 1,
              py: 0.5,
              borderRadius: "4px",
              bgcolor: "#fff3e0",
              color: "#714600",
            }}
          >
            {t("statusProcessing")}
          </Typography>
        );

      case "Pending":
      default:
        return (
          <Typography
            variant="caption"
            sx={{
              fontWeight: "bold",
              px: 1,
              py: 0.5,
              borderRadius: "4px",
              bgcolor: "#f5f5f5",
              color: "#424242",
            }}
          >
            {t("statusPending")}
          </Typography>
        );
    }
  }

  function OrderStatusControls({ order }: { order: OrderInfo }) {
    if (order.status === "Pending" || order.status === "Processing") {
      return <><RefreshOrderButton order={order} /><CancelOrderButton order={order} /></>;
    }
    if (order.status === "Failed") {
      return order.itemIds.map((itemId, itemIndex) => {
        const key = `${order.orderId}:${itemIndex}`;
        return <Tooltip key={key} title={`${t("retryDownload")} - ${itemId}`}>
          <span><IconButton size="small" color="error" aria-label={`${t("retryDownload")} - ${itemId}`}
            disabled={retrying === key} onClick={() => void handleRetry(order, itemId, itemIndex)}>
            {retrying === key ? <CircularProgress size={20} /> : <ReplayIcon fontSize="small" />}
          </IconButton></span>
        </Tooltip>;
      });
    }
    return null;
  }

  function CancelOrderButton({ order }: { order: OrderInfo }) {
    return (
      <Tooltip title={t("cancelPreparing")}>
        <IconButton size="small" aria-label={t("cancelPreparing")} onClick={() => expireOrder(order.orderId)}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    );
  }

  function RefreshOrderButton({ order }: { order: OrderInfo }) {
    const isRefreshing = refreshingOrderIds.has(order.orderId);
    return (
      <Tooltip title={t("refreshStatus")}>
        <span>
          <IconButton
            size="small"
            aria-label={t("refreshStatus")}
            disabled={isRefreshing}
            onClick={() => void handleStatusRefresh(order.orderId)}
          >
            {isRefreshing ? <CircularProgress size={20} /> : <RefreshIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
    );
  }

  const localOrders = orders;

  const formatDate = (iso: string) => new Date(iso).toLocaleString(language, {
    timeZone: 'UTC',
    timeZoneName: 'short',
    hour12: false,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  /** Every known field of an order, skipping empty ones. The raw download URL is signed, so only its expiry is shown. */
  const getOrderDetails = (order: OrderInfo): [string, string][] => {
    const expires = order.downloadUrl ? new URL(order.downloadUrl).searchParams.get("Expires") : null;
    const rows: [string, string | number | undefined | null][] = [
      [t("orderId"), order.orderId],
      [t("requestId"), order.requestId],
      [t("currentStatus"), order.serverStatus && order.serverStatus !== order.status ? `${order.status} (${order.serverStatus})` : order.status],
      [t("collection"), order.collection],
      [t("itemId"), order.itemIds.join(", ")],
      [t("downloadOrderKey"), order.orderKeys?.join(", ")],
      [t("fileFormat"), order.format],
      [t("dateRequested"), order.orderDate && formatDate(order.orderDate)],
      [t("lastUpdated"), order.lastUpdate && formatDate(order.lastUpdate)],
      [t("nextCheck"), order.nextCheckAt && formatDate(order.nextCheckAt)],
      [t("linkExpires"), expires && Number.isFinite(Number(expires)) ? formatDate(new Date(Number(expires) * 1000).toISOString()) : undefined],
      [t("statusCode"), order.code],
      [t("statusMessage"), order.message],
      [t("errorDetails"), order.error],
    ];
    return rows.filter((row): row is [string, string | number] => row[1] !== undefined && row[1] !== null && row[1] !== "")
      .map(([label, value]) => [label, String(value)]);
  };

  return (
    <Blind open={open} onClose={onClose} align="right" width={600} ariaLabelledBy="downloads-title">
      <Box sx={{ px: 1, pb: 1 }} data-tour="downloads">
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography id="downloads-title" variant="h6" color="primary" gutterBottom>{t('downloadPanelTitle')}</Typography>
          <Box
            role="group"
            aria-label={`${t('refreshAllDownloads')}, ${t('clearCompletedHistory')}`}
            sx={{ display: 'flex', alignItems: 'center', gap: 0.25, p: '2px', border: 1, borderColor: 'divider', borderRadius: 1 }}
          >
            <Tooltip title={refreshableOrders.length ? t('refreshAllDownloads') : t('noActiveDownloadsToRefresh')}>
              <span><IconButton size="small" aria-label={t('refreshAllDownloads')}
                disabled={refreshingOrderIds.size > 0 || refreshableOrders.length === 0}
                onClick={() => void handleRefreshAllOrders()}>
                {refreshingOrderIds.size > 0 ? <CircularProgress size={20} /> : <RefreshIcon fontSize="small" />}
              </IconButton></span>
            </Tooltip>
            <Tooltip title={t('clearCompletedHistory')}>
              <span><IconButton size="small" aria-label={t('clearCompletedHistory')}
                disabled={!localOrders.some(order => order.status === 'Available' || order.status === 'Failed')}
                color={localOrders.some(order => order.status === 'Available' || order.status === 'Failed') ? 'error' : 'default'}
                onClick={() => clearOrderHistory()}><DeleteSweepIcon fontSize="small" /></IconButton></span>
            </Tooltip>
          </Box>
        </Box>
        {localOrders.length === 0 ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 1, textAlign: "center" }}
          >
            {t("noDownloads")}
          </Typography>
        ) : (
          <Table size="small" sx={{ tableLayout: "fixed" }}>
            <TableBody>
              {localOrders.map((order: OrderInfo, idx: number) => {
                const rowKey = order.orderId || order.requestId || String(idx);
                const isExpanded = expandedOrder === rowKey;
                return (
                <Fragment key={rowKey}>
                <TableRow hover sx={{ '& > td': { borderBottom: isExpanded ? 0 : undefined } }}>
                  <TableCell
                    sx={{
                      p: 1,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, minWidth: 0 }}>
                    <ItemThumbnail key={JSON.stringify([username, stacEndpoint, order.collection, order.itemIds[0]])}
                      collection={order.collection} itemId={order.itemIds[0]} open={open} />
                    <Box sx={{ flex: 1, minWidth: 0, alignSelf: "stretch", display: "flex", flexDirection: "column" }}>
                    <Box sx={{ display: "flex", flexDirection: { xs: "column-reverse", sm: "row" }, gap: 1, flex: 1, minWidth: 0 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      component="div"
                      sx={{ overflowWrap: "anywhere" }}
                    >
                      <Box component="span" sx={visuallyHidden}>{t("collection")}: </Box>
                      {order.collection}
                    </Typography>
                    {order.orderKeys && order.orderKeys.length > 0 && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          component="div"
                          sx={{
                            fontSize: "0.85rem",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            lineHeight: "inherit"
                          }}
                          title={order.orderKeys[0]} // Shows the full key on native hover
                        >
                          <Box component="span" sx={visuallyHidden}>{t("downloadOrderKey")}: </Box>
                          {order.orderKeys[0]}
                        </Typography>
                    )}
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0, alignSelf: { xs: "flex-end", sm: "center" } }}>
                      <OrderStatusControls order={order} />
                      {(order.status === 'Available' || order.status === 'Failed') && (
                        <Tooltip title={t('removeFromHistory')}>
                          <IconButton size="small" color="error" aria-label={`${t('removeFromHistory')} - ${order.orderId}`}
                            onClick={() => clearOrderHistory(order)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mt: 0.5 }}>
                    <Box aria-live="polite" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      {order.status === "Available" && order.downloadUrl && (
                        <ButtonBase
                          onClick={() => handleDownload(order)}
                          aria-label={`${t("download")} - ${order.orderKeys?.[0] || order.orderId}`}
                          sx={{
                            typography: "caption",
                            fontWeight: "bold",
                            px: 1,
                            py: 0.5,
                            gap: 0.5,
                            borderRadius: "4px",
                            bgcolor: "#e8f5e9",
                            color: "#1b5e20",
                            whiteSpace: "nowrap",
                            "&:hover, &.Mui-focusVisible": { bgcolor: "#c8e6c9" },
                          }}
                        >
                          <DownloadIcon sx={{ fontSize: 14 }} />
                          {t("download")}
                        </ButtonBase>
                      )}
                      <OrderStatusLabel order={order} />
                    </Box>
                    <Link
                      component="button"
                      variant="caption"
                      aria-expanded={isExpanded}
                      aria-controls={isExpanded ? `download-details-${idx}` : undefined}
                      aria-label={`${t(isExpanded ? "hideDetails" : "showDetails")} - ${order.orderKeys?.[0] || order.orderId}`}
                      onClick={() => setExpandedOrder(isExpanded ? null : rowKey)}
                      sx={{ display: "inline-flex", alignItems: "center", flexShrink: 0, minHeight: 28 }}
                    >
                      {isExpanded ? t("hideDetails") : t("showDetails")}
                      <ExpandMoreIcon sx={{ fontSize: 16, transition: "transform 150ms", transform: isExpanded ? "rotate(180deg)" : "none" }} />
                    </Link>
                    </Box>
                    </Box>
                    </Box>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ py: 0, px: 1, ...(!isExpanded && { borderBottom: 0 }) }}>
                    <Collapse in={isExpanded} unmountOnExit>
                      <DetailsList id={`download-details-${idx}`} rows={getOrderDetails(order)} />
                    </Collapse>
                  </TableCell>
                </TableRow>
                </Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Box>
    </Blind>
  );
}
