'use strict';

// Renders the aggregated collector snapshot in the Prometheus text exposition format.
// Metric names match the OpsCore runtime exposition so existing dashboards, alerts and
// the SLO contract keep working once the collector is the scrape target.

function escapeLabel(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

function formatNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(6)));
}

function renderMetrics(snapshot, options) {
  const opts = options || {};
  const service = escapeLabel(opts.service || 'opscore');
  const version = escapeLabel(opts.version || '1.0.0');
  const lines = [];
  const counters = snapshot.counters || { requests: 0, errors: 0 };

  lines.push('# HELP opscore_http_requests_total Total HTTP requests observed across all reporting instances.');
  lines.push('# TYPE opscore_http_requests_total counter');
  lines.push('opscore_http_requests_total{service="' + service + '"} ' + formatNumber(counters.requests));

  lines.push('# HELP opscore_http_errors_total HTTP 5xx responses observed across all reporting instances.');
  lines.push('# TYPE opscore_http_errors_total counter');
  lines.push('opscore_http_errors_total{service="' + service + '"} ' + formatNumber(counters.errors));

  const histogram = snapshot.histogram;
  if (histogram && Array.isArray(histogram.counts) && Array.isArray(histogram.bounds)) {
    lines.push('# HELP opscore_http_request_duration_ms HTTP request duration in milliseconds; aggregated across instances.');
    lines.push('# TYPE opscore_http_request_duration_ms histogram');
    let cumulative = 0;
    for (let i = 0; i < histogram.counts.length; i++) {
      cumulative += histogram.counts[i];
      const le = i < histogram.bounds.length ? formatNumber(histogram.bounds[i]) : '+Inf';
      lines.push('opscore_http_request_duration_ms_bucket{service="' + service + '",le="' + le + '"} ' + formatNumber(cumulative));
    }
    lines.push('opscore_http_request_duration_ms_sum{service="' + service + '"} ' + formatNumber(histogram.sum));
    lines.push('opscore_http_request_duration_ms_count{service="' + service + '"} ' + formatNumber(histogram.count));
  }

  lines.push('# HELP opscore_collector_instances Instances that reported within the staleness window.');
  lines.push('# TYPE opscore_collector_instances gauge');
  lines.push('opscore_collector_instances ' + formatNumber(snapshot.instances || 0));

  lines.push('# HELP opscore_collector_stale_instances Tracked instances that stopped reporting.');
  lines.push('# TYPE opscore_collector_stale_instances gauge');
  lines.push('opscore_collector_stale_instances ' + formatNumber(snapshot.staleInstances || 0));

  lines.push('# HELP opscore_collector_ingest_total Accepted ingest requests.');
  lines.push('# TYPE opscore_collector_ingest_total counter');
  lines.push('opscore_collector_ingest_total ' + formatNumber(snapshot.ingestTotal || 0));

  lines.push('# HELP opscore_collector_ingest_rejected_total Rejected ingest requests.');
  lines.push('# TYPE opscore_collector_ingest_rejected_total counter');
  lines.push('opscore_collector_ingest_rejected_total ' + formatNumber(snapshot.rejectedTotal || 0));

  lines.push('# HELP opscore_collector_counter_resets_total Detected per-instance counter resets.');
  lines.push('# TYPE opscore_collector_counter_resets_total counter');
  lines.push('opscore_collector_counter_resets_total ' + formatNumber(snapshot.resetsTotal || 0));

  lines.push('# HELP opscore_collector_series_pruned_total Instance series removed by retention.');
  lines.push('# TYPE opscore_collector_series_pruned_total counter');
  lines.push('opscore_collector_series_pruned_total ' + formatNumber(snapshot.prunedTotal || 0));

  lines.push('# HELP opscore_collector_last_ingest_timestamp_seconds Unix time of the last accepted ingest.');
  lines.push('# TYPE opscore_collector_last_ingest_timestamp_seconds gauge');
  lines.push('opscore_collector_last_ingest_timestamp_seconds ' + formatNumber(Math.floor((snapshot.lastIngestMs || 0) / 1000)));

  lines.push('# HELP opscore_collector_build_info Collector build identity.');
  lines.push('# TYPE opscore_collector_build_info gauge');
  lines.push('opscore_collector_build_info{version="' + version + '"} 1');

  return lines.join('\n') + '\n';
}

module.exports = { renderMetrics: renderMetrics, escapeLabel: escapeLabel };