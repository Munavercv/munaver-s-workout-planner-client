/**
 * Reads a FIT, TCX or GPX activity file (e.g. exported from Strava or Komoot) in the
 * browser and returns its summary numbers. The route never leaves the device.
 */
import { ACTIVITY_LIMITS } from './metrics.js';

const MAX_MB = 25;
export const MAX_BYTES = MAX_MB * 1024 * 1024;

/** An error whose message is meant for the user. */
export class ActivityFileError extends Error {}

const tooBig = () => new ActivityFileError(`That file is too big (max ${MAX_MB} MB)`);
const damaged = () => new ActivityFileError("That file can't be read. It may be damaged: try downloading it again.");
const empty = () => new ActivityFileError('No recorded activity found in that file');
const unsupported = () => new ActivityFileError('Unsupported file. Use a FIT, TCX or GPX file.');

const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null);
/** Sum of the known values, or null when none is known. */
const sum = (values) => values.reduce((total, v) => (v == null ? total : (total ?? 0) + v), null);
const max = (values) => values.reduce((top, v) => (v == null || v <= top ? top : v), null);
const millis = (v) => {
  const t = v instanceof Date ? v.getTime() : typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};
/** Average of `{ value, weight }`, ignoring unknown values. */
function average(entries) {
  const known = entries.filter((e) => e.value != null && e.weight > 0);
  const weight = known.reduce((n, e) => n + e.weight, 0);
  return weight ? known.reduce((n, e) => n + e.value * e.weight, 0) / weight : null;
}

/** Our session type for a file's sport name, or null when there's no clear match. */
export function sportToType(sport) {
  const s = String(sport ?? '').toLowerCase();
  if (/run|jog/.test(s)) return 'Running';
  if (/cycl|bik|ride/.test(s)) return 'Cycling';
  if (/swim/.test(s)) return 'Swimming';
  if (/hik/.test(s)) return 'Hiking';
  if (/walk/.test(s)) return 'Walking';
  return null;
}

// ---- Working things out from track points: { t (ms), lat, lon, ele, hr } ----

/** Metres between two points. */
function metresBetween(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const MIN_CLIMB = 3; // metres; smaller changes are mostly GPS noise

function climbed(points) {
  let ref = null;
  let gain = null;
  for (const { ele } of points) {
    if (ele == null) continue;
    gain ??= 0;
    ref ??= ele;
    if (Math.abs(ele - ref) < MIN_CLIMB) continue;
    if (ele > ref) gain += ele - ref;
    ref = ele;
  }
  return gain;
}

const WINDOW_SEC = 10; // judge speed over a few seconds: point-to-point speed is too jumpy
const GAP_SEC = 30; // a longer silence (auto-pause, sparse track) is judged on its own
const MOVING_SPEED = 0.4; // m/s

function movingSeconds(points) {
  let total = 0;
  const judge = (a, b) => {
    const sec = (b.t - a.t) / 1000;
    if (sec > 0 && metresBetween(a, b) / sec >= MOVING_SPEED) total += sec;
  };
  let start = points[0];
  for (let i = 1; i < points.length; i++) {
    const [prev, point] = [points[i - 1], points[i]];
    if (point.t - prev.t > GAP_SEC * 1000) {
      judge(start, prev);
      judge(prev, point);
      start = point;
    } else if (point.t - start.t >= WINDOW_SEC * 1000 || i === points.length - 1) {
      judge(start, point);
      start = point;
    }
  }
  return total;
}

function timeSpan(points) {
  const times = points.map((p) => p.t).filter((t) => t != null);
  if (!times.length) return { startedAt: null, elapsedSec: null };
  // Not Math.min(...times): long recordings have too many points to spread.
  const [first, last] = times.reduce(([a, b], t) => [Math.min(a, t), Math.max(b, t)], [Infinity, -Infinity]);
  return { startedAt: first, elapsedSec: (last - first) / 1000 || null };
}

const heartRate = (points) => ({
  avgHr: average(points.map((p) => ({ value: p.hr, weight: 1 }))),
  maxHr: max(points.map((p) => p.hr)),
});

// ---- Formats ----

function fromGpx(gpx) {
  const tracks = list(gpx.trk);
  const segments = tracks
    .flatMap((trk) => list(trk.trkseg))
    .map((seg) =>
      list(seg.trkpt)
        .map((p) => ({
          lat: num(p['@lat']),
          lon: num(p['@lon']),
          ele: num(p.ele),
          t: millis(p.time),
          hr: num(list(p.extensions?.TrackPointExtension)[0]?.hr ?? p.extensions?.hr),
        }))
        .filter((p) => p.lat != null && p.lon != null),
    )
    .filter((points) => points.length > 1);
  const points = segments.flat();
  if (!points.length) throw empty();

  const timed = segments.map((s) => s.filter((p) => p.t != null)).filter((s) => s.length > 1);
  return {
    name: text(tracks[0].name) ?? text(gpx.metadata?.name),
    sport: tracks[0].type,
    ...timeSpan(points),
    distanceM: sum(segments.map((s) => s.reduce((d, p, i) => (i ? d + metresBetween(s[i - 1], p) : 0), 0))),
    movingSec: sum(timed.map(movingSeconds)),
    elevationM: sum(segments.map(climbed)),
    ...heartRate(points),
  };
}

function fromTcx(tcx) {
  const activities = list(tcx.Activities?.Activity);
  const laps = activities.flatMap((a) => list(a.Lap));
  if (!laps.length) throw empty();

  const tracks = laps.map((lap) =>
    list(lap.Track)
      .flatMap((track) => list(track.Trackpoint))
      .map((p) => ({ t: millis(p.Time), ele: num(p.AltitudeMeters), hr: num(p.HeartRateBpm?.Value) })),
  );
  const points = tracks.flat();
  const span = timeSpan(points);
  const fromPoints = heartRate(points);
  const seconds = laps.map((lap) => num(lap.TotalTimeSeconds));
  return {
    name: null, // TCX has no title; its Id is a date
    sport: activities[0]['@Sport'],
    startedAt: span.startedAt ?? millis(laps[0]['@StartTime']) ?? millis(activities[0].Id),
    elapsedSec: span.elapsedSec,
    distanceM: sum(laps.map((lap) => num(lap.DistanceMeters))),
    movingSec: sum(seconds),
    elevationM: climbed(points),
    calories: sum(laps.map((lap) => num(lap.Calories))),
    avgHr: fromPoints.avgHr ?? average(laps.map((lap, i) => ({ value: num(lap.AverageHeartRateBpm?.Value), weight: seconds[i] }))),
    maxHr: max([fromPoints.maxHr, ...laps.map((lap) => num(lap.MaximumHeartRateBpm?.Value))]),
    maxSpeed: max(laps.map((lap) => num(lap.MaximumSpeed))),
  };
}

async function fromFit(bytes) {
  const { default: FitParser } = await import('fit-file-parser');
  let data;
  try {
    // Lenient about checksums, which some devices get wrong. A copy, so it gets exactly this file's bytes.
    data = await new FitParser().parseAsync(bytes.slice().buffer);
  } catch {
    throw damaged();
  }
  const sessions = data.sessions ?? []; // more than one in e.g. a triathlon
  if (!sessions.length) throw empty();
  const total = (key) => sum(sessions.map((s) => num(s[key])));
  return {
    name: null,
    sport: sessions[0].sport,
    startedAt: millis(sessions[0].start_time),
    distanceM: total('total_distance'),
    movingSec: sum(sessions.map((s) => num(s.total_moving_time) ?? num(s.total_timer_time))),
    elapsedSec: total('total_elapsed_time'),
    elevationM: total('total_ascent'),
    calories: total('total_calories'),
    avgHr: average(sessions.map((s) => ({ value: num(s.avg_heart_rate), weight: num(s.total_timer_time) }))),
    maxHr: max(sessions.map((s) => num(s.max_heart_rate))),
    maxSpeed: max(sessions.map((s) => num(s.enhanced_max_speed) ?? num(s.max_speed))),
  };
}

async function parseXml(xml) {
  const { XMLParser, XMLValidator } = await import('fast-xml-parser');
  if (XMLValidator.validate(xml) !== true) throw damaged();
  try {
    return new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@',
      removeNSPrefix: true,
      parseTagValue: false, // keep titles like "007" as they are
    }).parse(xml);
  } catch {
    throw damaged();
  }
}

// ---- Entry point ----

async function gunzip(bytes) {
  const chunks = [];
  let size = 0;
  try {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      size += r.value.length;
      if (size > MAX_BYTES) {
        reader.cancel().catch(() => {});
        throw tooBig();
      }
      chunks.push(r.value);
    }
  } catch (e) {
    throw e instanceof ActivityFileError ? e : damaged();
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** Whole numbers where we store them; zero, missing or impossible values become null. */
function clean({ name, sport, startedAt, ...values }, format) {
  const out = { format, name: name ?? null, sport: sportToType(sport), startedAt: startedAt == null ? null : new Date(startedAt).toISOString() };
  for (const [key, limit] of Object.entries(ACTIVITY_LIMITS)) {
    const v = values[key];
    const rounded = v == null ? null : key === 'maxSpeed' ? Math.round(v * 100) / 100 : Math.round(v);
    // A flat route really has 0 m of climbing; any other 0 means "not recorded".
    const known = rounded != null && rounded <= limit && (key === 'elevationM' ? rounded >= 0 : rounded > 0);
    out[key] = known ? rounded : null;
  }
  if (out.distanceM == null && out.movingSec == null) throw empty();
  return out;
}

/** Summary of an activity file. Throws ActivityFileError with a message for the user. */
export async function parseActivityFile(file) {
  if (file.size > MAX_BYTES) throw tooBig();
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes);

  // Go by content: browsers and apps often rename downloads.
  if (new TextDecoder().decode(bytes.subarray(8, 12)) === '.FIT') return clean(await fromFit(bytes), 'fit');

  // Some exports start with blank lines, which strict XML doesn't allow.
  const xml = new TextDecoder().decode(bytes).trimStart();
  const root = /<(?:\w+:)?(gpx|TrainingCenterDatabase)[\s>]/.exec(xml.slice(0, 5000))?.[1];
  if (!xml.startsWith('<') || !root) throw unsupported();
  const doc = await parseXml(xml);
  return root === 'gpx' ? clean(fromGpx(doc.gpx), 'gpx') : clean(fromTcx(doc.TrainingCenterDatabase), 'tcx');
}
