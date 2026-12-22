# Local performance

Windows, Node 22.19.0, MongoDB single-member temporary replica set. Each group used ten committed ticks with a 150 ms pause after each tick. Native ws clients and Express shared one Node process. Latency in ms is wall-clock receipt minus event.at, including database work after event creation. No remote network, TLS, AI, browser rendering or load balancer. No extrapolation to public latency.

|Clients|Unready|Expected|Received|Missing|min|mean|median|p95|p99|max|CPU %|RSS MiB|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|50|0%|500|500|0|14|40.12|30.5|96|97|97|15.23|87.18|
|100|0%|1000|1000|0|33|696.30|323|1983|2344|2474|6.37|109.14|
|200|0%|2000|2000|0|38|229.18|165|751|788|791|18.26|121.11|
|500 burst|53.6%|5000|2320|2680|33|84.13|78|159|169|171|15.70|125.77|
|500 ramp|0%|5000|5000|0|151|266.49|241|455|477|481|40.21|116.86|

Zero observed duplicates and sequence inversions in each group. Missing includes intended clients that never received initial state. Burst latencies describe survivors only. Ramp used batches of 20 every 250 ms and a fresh DB. One trial each, different match states, variable system load. No proof of a capacity ceiling or root cause. 50/50 met one second. Actual auto tick gaps were 2511 and 2501 ms separately. Existing 50-client test passed too.

CPU is user plus system time divided by elapsed time during delivery and wait, as a percentage of one core. RSS is a point sample around socket termination. Mongo and Chromium excluded. Post-GC JS heap in successive burst groups 59.83, 60.09, 60.99, 61.73 MiB. No leak conclusion from four batches. Stale no-pong client disconnected. Hub pings every 20 s, terminates over 8 MiB buffered, uses callbacks above 512 KiB on replay. Slow-reader saturation and prolonged churn remain unverified. See load.json and ramp.json.

## Untested scale hypotheses

- 1,000 fans — simultaneous reconnects hit per-peer Mongo reads. Prediction transactions all write one match document. Benchmark contention and stagger retries.
- 10,000 — per-tick ball plus full-state egress, connection memory and repeated cycle aggregations become candidates. Cache standings, add snapshot checkpoints, partition fanout.
- 100,000 — 1 KB per fan alone implies 100 MB per tick before state and transport overhead. Measure network, queues, descriptors and worker stalls. Separate authoritative simulation from regional gateways, use compact deltas, durable jobs and recovery. No claim of supporting these sizes.

