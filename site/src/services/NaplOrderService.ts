import { formatHttpErrorDetails } from "../utils/HttpErrorDetails";

export interface NaplMediaTypeOptions {
  formats: string[];
  image_resolutions?: number[];
}

export interface NaplOrderOptions {
  media_types: string[];
  formats: string[];
  image_resolutions: number[];
  flight_line_index_map: boolean[];
  calibration_report: boolean[];
  letter_of_certification: boolean[];
  rush_order: boolean[];
  comment?: { type: string; maxLength: number };
  media_type_options: Record<string, NaplMediaTypeOptions>;
}

export interface NaplOrderSelection {
  media_type: string;
  formats?: string;
  image_resolution?: number;
  flight_line_index_map?: boolean;
  calibration_report?: boolean;
  letter_of_certification?: boolean;
  rush_order?: boolean;
  comment?: string;
}

export interface NaplOrderItem {
  unique_identifier: string;
  options: NaplOrderSelection;
}

export interface NaplOrderResponse {
  order_id?: string;
  order_number?: number;
  status?: string;
  [key: string]: unknown;
}

const API_ROOT = "/napl/v1";

/** Error carrying the raw HTTP exchange so users can share it with support. */
export class NaplHttpError extends Error {
  readonly details: string;

  constructor(message: string, details: string) {
    super(message);
    this.name = "NaplHttpError";
    this.details = details;
  }
}

const readResponse = async (response: Response, method: string): Promise<Record<string, unknown>> => {
  const responseText = await response.text();
  const fail = (message: string): never => {
    throw new NaplHttpError(message, formatHttpErrorDetails({
      method, url: response.url, status: response.status, statusText: response.statusText, body: responseText,
    }));
  };
  let payload: unknown = {};
  if (responseText.trim()) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      fail(response.ok
        ? "NAPL order service returned a non-JSON response. Check the configured proxy target."
        : `NAPL order service returned HTTP ${response.status}.`);
    }
  }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    fail("NAPL order service returned an unexpected response.");
  }
  const data = payload as Record<string, unknown>;
  if (!response.ok) {
    const invalidItems = Array.isArray(data.invalid_items)
      ? ` ${data.invalid_items.join(", ")}`
      : "";
    fail(String(data.message || data.error || data.detail || `NAPL order service returned HTTP ${response.status}.${invalidItems}`));
  }
  return data;
};

export async function getNaplOrderOptions(): Promise<NaplOrderOptions> {
  const response = await fetch(`${API_ROOT}/order-options`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const options = await readResponse(response, "GET");
  const result: NaplOrderOptions = {
    media_types: Array.isArray(options.media_types) ? options.media_types.map(String) : [],
    formats: Array.isArray(options.formats) ? options.formats.map(String) : [],
    image_resolutions: Array.isArray(options.image_resolutions)
      ? options.image_resolutions.map(Number).filter(Number.isFinite)
      : [],
    flight_line_index_map: Array.isArray(options.flight_line_index_map)
      ? options.flight_line_index_map.map(v => v === true || v === "true")
      : [],
    calibration_report: Array.isArray(options.calibration_report)
      ? options.calibration_report.map(v => v === true || v === "true")
      : [],
    letter_of_certification: Array.isArray(options.letter_of_certification)
      ? options.letter_of_certification.map(v => v === true || v === "true")
      : [],
    rush_order: Array.isArray(options.rush_order)
      ? options.rush_order.map(v => v === true || v === "true")
      : [],
    comment: options.comment && typeof options.comment === "object"
      ? { type: String((options.comment as Record<string, unknown>).type ?? "string"), maxLength: Number((options.comment as Record<string, unknown>).maxLength ?? 250) }
      : undefined,
    media_type_options: {},
  };
  if (!result.media_types.length || !result.formats.length || !result.image_resolutions.length) {
    throw new Error("NAPL order service returned no selectable order options. Check that the configured service is available.");
  }
  for (const mediaType of result.media_types) {
    if (options.media_type_options === undefined) {
      result.media_type_options[mediaType] = {
        formats: result.formats, image_resolutions: result.image_resolutions,
      };
      continue;
    }
    const rule = options.media_type_options && typeof options.media_type_options === "object"
      ? (options.media_type_options as Record<string, unknown>)[mediaType] : undefined;
    const fields = rule && typeof rule === "object" ? rule as Record<string, unknown> : {};
    result.media_type_options[mediaType] = {
      formats: Array.isArray(fields.formats) ? fields.formats.map(String) : [],
      image_resolutions: Array.isArray(fields.image_resolutions) ? fields.image_resolutions.map(Number).filter(Number.isFinite) : [],
    };
  }
  return result;
}

export function normalizeNaplSelection(selection: NaplOrderSelection, available: NaplOrderOptions): NaplOrderSelection {
  const legacyPrint = available.media_types.includes("PaperPrint")
    && (selection.media_type === "ContactPrint" || selection.media_type === "Enlargement");
  const mediaType = legacyPrint ? "PaperPrint" : selection.media_type;
  const format = legacyPrint ? selection.media_type : selection.formats;
  const rule = available.media_type_options[mediaType];
  const result: NaplOrderSelection = { media_type: mediaType };
  if (rule?.formats.length) {
    result.formats = rule.formats.find(value => value === format)
      ?? rule.formats.find(value => value.toUpperCase() === "TIFF")
      ?? rule.formats[0];
  }
  if (rule?.image_resolutions?.length) {
    result.image_resolution = rule.image_resolutions.find(value => value === selection.image_resolution) ?? rule.image_resolutions[0];
  }
  if (selection.flight_line_index_map !== undefined) {
    result.flight_line_index_map = selection.flight_line_index_map;
  }
  if (selection.calibration_report !== undefined) {
    result.calibration_report = selection.calibration_report;
  }
  if (selection.letter_of_certification !== undefined) {
    result.letter_of_certification = selection.letter_of_certification;
  }
  if (selection.rush_order !== undefined) {
    result.rush_order = selection.rush_order;
  }
  if (selection.comment !== undefined) {
    result.comment = selection.comment;
  }
  return result;
}

export async function submitNaplOrder(
  items: NaplOrderItem[],
  accessToken: string,
): Promise<NaplOrderResponse> {
  if (items.length === 0 || items.length > 100) {
    throw new Error("A NAPL order must contain between 1 and 100 item lines.");
  }
  if (items.some(item => item.options.flight_line_index_map !== undefined
    && typeof item.options.flight_line_index_map !== "boolean")) {
    throw new Error("Each flight-line index map must be a boolean value when requested.");
  }
  if (items.some(item => item.options.calibration_report !== undefined
    && typeof item.options.calibration_report !== "boolean")) {
    throw new Error("Each calibration report must be a boolean value when requested.");
  }
  if (items.some(item => item.options.letter_of_certification !== undefined
    && typeof item.options.letter_of_certification !== "boolean")) {
    throw new Error("Each letter of certification must be a boolean value when requested.");
  }
  if (items.some(item => item.options.rush_order !== undefined
    && typeof item.options.rush_order !== "boolean")) {
    throw new Error("Each rush-order selection must be a boolean value when requested.");
  }

  const response = await fetch(`${API_ROOT}/orders`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({ items }),
  });

  return await readResponse(response, "POST") as NaplOrderResponse;
}