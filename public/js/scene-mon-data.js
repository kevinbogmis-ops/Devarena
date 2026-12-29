// Vrais relevés de node_exporter 1.13 et de Prometheus 3.17, faits dans le laboratoire des leçons Monitoring.
// Fichier produit par tools/mon-data.js : ne pas le modifier à la main.
// node, prom : « nom|type|aide » puis une ligne « étiquettes valeur » par série.
// rec[leçon] : g = instants des collectes, s = séries qui changent (n° de ligne, première valeur, puis écarts en centièmes après « : », ou valeurs après « = »).
const MonData = {
  node: `go_gc_duration_seconds|s|A summary of the wall-time pause (stop-the-world) duration in garbage collection cycles.
 {quantile="0"} 0
 {quantile="0.25"} 0
 {quantile="0.5"} 0
 {quantile="0.75"} 0
 {quantile="1"} 0
 _sum 0
 _count 0
go_gc_gogc_percent|g|Heap size target percentage configured by the user, otherwise 100. This value is set by the GOGC environment variable, and the runtime/debug.SetGCPercent function. Sourced from /gc/gogc:percent.
  100
go_gc_gomemlimit_bytes|g|Go runtime memory limit configured by the user, otherwise math.MaxInt64. This value is set by the GOMEMLIMIT environment variable, and the runtime/debug.SetMemoryLimit function. Sourced from /gc/gomemlimit:bytes.
  9.223372036854776e+18
go_goroutines|g|Number of goroutines that currently exist.
  7
go_info|g|Information about the Go environment.
 {version="go1.27.4"} 1
go_memstats_alloc_bytes|g|Number of bytes allocated in heap and currently in use. Equals to /memory/classes/heap/objects:bytes.
  1.525016e+06
go_memstats_alloc_bytes_total|c|Total number of bytes allocated in heap until now, even if released already. Equals to /gc/heap/allocs:bytes.
  1.525016e+06
go_memstats_buck_hash_sys_bytes|g|Number of bytes used by the profiling bucket hash table. Equals to /memory/classes/profiling/buckets:bytes.
  1.446428e+06
go_memstats_frees_total|c|Total number of heap objects frees. Equals to /gc/heap/frees:objects + /gc/heap/tiny/allocs:objects.
  716
go_memstats_gc_sys_bytes|g|Number of bytes used for garbage collection system metadata. Equals to /memory/classes/metadata/other:bytes.
  2.008336e+06
go_memstats_heap_alloc_bytes|g|Number of heap bytes allocated and currently in use, same as go_memstats_alloc_bytes. Equals to /memory/classes/heap/objects:bytes.
  1.525016e+06
go_memstats_heap_idle_bytes|g|Number of heap bytes waiting to be used. Equals to /memory/classes/heap/released:bytes + /memory/classes/heap/free:bytes.
  4.87424e+06
go_memstats_heap_inuse_bytes|g|Number of heap bytes that are in use. Equals to /memory/classes/heap/objects:bytes + /memory/classes/heap/unused:bytes
  3.055616e+06
go_memstats_heap_objects|g|Number of currently allocated objects. Equals to /gc/heap/objects:objects.
  10248
go_memstats_heap_released_bytes|g|Number of heap bytes released to OS. Equals to /memory/classes/heap/released:bytes.
  4.87424e+06
go_memstats_heap_sys_bytes|g|Number of heap bytes obtained from system. Equals to /memory/classes/heap/objects:bytes + /memory/classes/heap/unused:bytes + /memory/classes/heap/released:bytes + /memory/classes/heap/free:bytes.
  7.929856e+06
go_memstats_last_gc_time_seconds|g|Number of seconds since 1970 of last garbage collection.
  0
go_memstats_mallocs_total|c|Total number of heap objects allocated, both live and gc-ed. Semantically a counter version for go_memstats_heap_objects gauge. Equals to /gc/heap/allocs:objects + /gc/heap/tiny/allocs:objects.
  10964
go_memstats_mcache_inuse_bytes|g|Number of bytes in use by mcache structures. Equals to /memory/classes/metadata/mcache/inuse:bytes.
  2296
go_memstats_mcache_sys_bytes|g|Number of bytes used for mcache structures obtained from system. Equals to /memory/classes/metadata/mcache/inuse:bytes + /memory/classes/metadata/mcache/free:bytes.
  64288
go_memstats_mspan_inuse_bytes|g|Number of bytes in use by mspan structures. Equals to /memory/classes/metadata/mspan/inuse:bytes.
  47680
go_memstats_mspan_sys_bytes|g|Number of bytes used for mspan structures obtained from system. Equals to /memory/classes/metadata/mspan/inuse:bytes + /memory/classes/metadata/mspan/free:bytes.
  48960
go_memstats_next_gc_bytes|g|Number of heap bytes when next garbage collection will take place. Equals to /gc/heap/goal:bytes.
  4.194304e+06
go_memstats_other_sys_bytes|g|Number of bytes used for other system allocations. Equals to /memory/classes/other:bytes.
  845692
go_memstats_stack_inuse_bytes|g|Number of bytes obtained from system for stack allocator in non-CGO environments. Equals to /memory/classes/heap/stacks:bytes.
  458752
go_memstats_stack_sys_bytes|g|Number of bytes obtained from system for stack allocator. Equals to /memory/classes/heap/stacks:bytes + /memory/classes/os-stacks:bytes.
  458752
go_memstats_sys_bytes|g|Number of bytes obtained from system. Equals to /memory/classes/total:byte.
  1.2802312e+07
go_sched_gomaxprocs_threads|g|The current runtime.GOMAXPROCS setting, or the number of operating system threads that can execute user-level Go code simultaneously. Sourced from /sched/gomaxprocs:threads.
  1
go_threads|g|Number of OS threads created.
  6
node_boot_time_seconds|g|Node boot time, in unixtime.
  1.798545749e+09
node_context_switches_total|c|Total number of context switches.
  1.8951078e+07
node_cooling_device_cur_state|g|Current throttle state of the cooling device
 {name="0",type="Processor"} 0
 {name="1",type="Processor"} 0
 {name="10",type="Processor"} 0
 {name="11",type="Processor"} 0
 {name="12",type="Processor"} 0
 {name="13",type="Processor"} 0
 {name="14",type="Processor"} 0
 {name="15",type="Processor"} 0
 {name="16",type="Processor"} 0
 {name="17",type="Processor"} 0
 {name="18",type="Processor"} 0
 {name="19",type="Processor"} 0
 {name="2",type="Processor"} 0
 {name="20",type="Processor"} 0
 {name="21",type="Processor"} 0
 {name="22",type="Processor"} 0
 {name="23",type="Processor"} 0
 {name="24",type="Processor"} 0
 {name="25",type="Processor"} 0
 {name="26",type="Processor"} 0
 {name="27",type="Processor"} 0
 {name="3",type="Processor"} 0
 {name="4",type="Processor"} 0
 {name="5",type="Processor"} 0
 {name="6",type="Processor"} 0
 {name="7",type="Processor"} 0
 {name="8",type="Processor"} 0
 {name="9",type="Processor"} 0
node_cooling_device_max_state|g|Maximum throttle state of the cooling device
 {name="0",type="Processor"} 0
 {name="1",type="Processor"} 0
 {name="10",type="Processor"} 0
 {name="11",type="Processor"} 0
 {name="12",type="Processor"} 0
 {name="13",type="Processor"} 0
 {name="14",type="Processor"} 0
 {name="15",type="Processor"} 0
 {name="16",type="Processor"} 0
 {name="17",type="Processor"} 0
 {name="18",type="Processor"} 0
 {name="19",type="Processor"} 0
 {name="2",type="Processor"} 0
 {name="20",type="Processor"} 0
 {name="21",type="Processor"} 0
 {name="22",type="Processor"} 0
 {name="23",type="Processor"} 0
 {name="24",type="Processor"} 0
 {name="25",type="Processor"} 0
 {name="26",type="Processor"} 0
 {name="27",type="Processor"} 0
 {name="3",type="Processor"} 0
 {name="4",type="Processor"} 0
 {name="5",type="Processor"} 0
 {name="6",type="Processor"} 0
 {name="7",type="Processor"} 0
 {name="8",type="Processor"} 0
 {name="9",type="Processor"} 0
node_cpu_guest_seconds_total|c|Seconds the CPUs spent in guests (VMs) for each mode.
 {cpu="0",mode="nice"} 0
 {cpu="0",mode="user"} 0
 {cpu="1",mode="nice"} 0
 {cpu="1",mode="user"} 0
 {cpu="10",mode="nice"} 0
 {cpu="10",mode="user"} 0
 {cpu="11",mode="nice"} 0
 {cpu="11",mode="user"} 0
 {cpu="12",mode="nice"} 0
 {cpu="12",mode="user"} 0
 {cpu="13",mode="nice"} 0
 {cpu="13",mode="user"} 0
 {cpu="14",mode="nice"} 0
 {cpu="14",mode="user"} 0
 {cpu="15",mode="nice"} 0
 {cpu="15",mode="user"} 0
 {cpu="16",mode="nice"} 0
 {cpu="16",mode="user"} 0
 {cpu="17",mode="nice"} 0
 {cpu="17",mode="user"} 0
 {cpu="18",mode="nice"} 0
 {cpu="18",mode="user"} 0
 {cpu="19",mode="nice"} 0
 {cpu="19",mode="user"} 0
 {cpu="2",mode="nice"} 0
 {cpu="2",mode="user"} 0
 {cpu="20",mode="nice"} 0
 {cpu="20",mode="user"} 0
 {cpu="21",mode="nice"} 0
 {cpu="21",mode="user"} 0
 {cpu="22",mode="nice"} 0
 {cpu="22",mode="user"} 0
 {cpu="23",mode="nice"} 0
 {cpu="23",mode="user"} 0
 {cpu="24",mode="nice"} 0
 {cpu="24",mode="user"} 0
 {cpu="25",mode="nice"} 0
 {cpu="25",mode="user"} 0
 {cpu="26",mode="nice"} 0
 {cpu="26",mode="user"} 0
 {cpu="27",mode="nice"} 0
 {cpu="27",mode="user"} 0
 {cpu="3",mode="nice"} 0
 {cpu="3",mode="user"} 0
 {cpu="4",mode="nice"} 0
 {cpu="4",mode="user"} 0
 {cpu="5",mode="nice"} 0
 {cpu="5",mode="user"} 0
 {cpu="6",mode="nice"} 0
 {cpu="6",mode="user"} 0
 {cpu="7",mode="nice"} 0
 {cpu="7",mode="user"} 0
 {cpu="8",mode="nice"} 0
 {cpu="8",mode="user"} 0
 {cpu="9",mode="nice"} 0
 {cpu="9",mode="user"} 0
node_cpu_seconds_total|c|Seconds the CPUs spent in each mode.
 {cpu="0",mode="idle"} 6054.69
 {cpu="0",mode="iowait"} 7.45
 {cpu="0",mode="irq"} 0
 {cpu="0",mode="nice"} 0
 {cpu="0",mode="softirq"} 63.52
 {cpu="0",mode="steal"} 0
 {cpu="0",mode="system"} 7.22
 {cpu="0",mode="user"} 10.77
 {cpu="1",mode="idle"} 6059.37
 {cpu="1",mode="iowait"} 13.96
 {cpu="1",mode="irq"} 0
 {cpu="1",mode="nice"} 0
 {cpu="1",mode="softirq"} 13.43
 {cpu="1",mode="steal"} 0
 {cpu="1",mode="system"} 6.12
 {cpu="1",mode="user"} 4.79
 {cpu="10",mode="idle"} 6038.43
 {cpu="10",mode="iowait"} 11.17
 {cpu="10",mode="irq"} 0
 {cpu="10",mode="nice"} 0
 {cpu="10",mode="softirq"} 0
 {cpu="10",mode="steal"} 0
 {cpu="10",mode="system"} 12.34
 {cpu="10",mode="user"} 21.15
 {cpu="11",mode="idle"} 6070.71
 {cpu="11",mode="iowait"} 3.47
 {cpu="11",mode="irq"} 0
 {cpu="11",mode="nice"} 0
 {cpu="11",mode="softirq"} 0.02
 {cpu="11",mode="steal"} 0
 {cpu="11",mode="system"} 4.27
 {cpu="11",mode="user"} 7.42
 {cpu="12",mode="idle"} 6043.58
 {cpu="12",mode="iowait"} 8.79
 {cpu="12",mode="irq"} 0
 {cpu="12",mode="nice"} 0
 {cpu="12",mode="softirq"} 0
 {cpu="12",mode="steal"} 0
 {cpu="12",mode="system"} 11.21
 {cpu="12",mode="user"} 19.07
 {cpu="13",mode="idle"} 6074.79
 {cpu="13",mode="iowait"} 1.44
 {cpu="13",mode="irq"} 0
 {cpu="13",mode="nice"} 0
 {cpu="13",mode="softirq"} 0.01
 {cpu="13",mode="steal"} 0
 {cpu="13",mode="system"} 3.78
 {cpu="13",mode="user"} 6.12
 {cpu="14",mode="idle"} 6051.44
 {cpu="14",mode="iowait"} 1.38
 {cpu="14",mode="irq"} 0
 {cpu="14",mode="nice"} 0
 {cpu="14",mode="softirq"} 0
 {cpu="14",mode="steal"} 0
 {cpu="14",mode="system"} 11.04
 {cpu="14",mode="user"} 19.15
 {cpu="15",mode="idle"} 6074.38
 {cpu="15",mode="iowait"} 2.18
 {cpu="15",mode="irq"} 0
 {cpu="15",mode="nice"} 0
 {cpu="15",mode="softirq"} 0
 {cpu="15",mode="steal"} 0
 {cpu="15",mode="system"} 3.52
 {cpu="15",mode="user"} 5.49
 {cpu="16",mode="idle"} 6051.39
 {cpu="16",mode="iowait"} 3.44
 {cpu="16",mode="irq"} 0
 {cpu="16",mode="nice"} 0
 {cpu="16",mode="softirq"} 0
 {cpu="16",mode="steal"} 0
 {cpu="16",mode="system"} 10.72
 {cpu="16",mode="user"} 17.4
 {cpu="17",mode="idle"} 6077.79
 {cpu="17",mode="iowait"} 0.24
 {cpu="17",mode="irq"} 0
 {cpu="17",mode="nice"} 0
 {cpu="17",mode="softirq"} 0.01
 {cpu="17",mode="steal"} 0
 {cpu="17",mode="system"} 3.09
 {cpu="17",mode="user"} 5.13
 {cpu="18",mode="idle"} 6051.62
 {cpu="18",mode="iowait"} 1.44
 {cpu="18",mode="irq"} 0
 {cpu="18",mode="nice"} 0
 {cpu="18",mode="softirq"} 0
 {cpu="18",mode="steal"} 0
 {cpu="18",mode="system"} 10.38
 {cpu="18",mode="user"} 19.59
 {cpu="19",mode="idle"} 6076.58
 {cpu="19",mode="iowait"} 0.81
 {cpu="19",mode="irq"} 0
 {cpu="19",mode="nice"} 0
 {cpu="19",mode="softirq"} 0
 {cpu="19",mode="steal"} 0
 {cpu="19",mode="system"} 3.2
 {cpu="19",mode="user"} 5.76
 {cpu="2",mode="idle"} 6053.8
 {cpu="2",mode="iowait"} 6.93
 {cpu="2",mode="irq"} 0
 {cpu="2",mode="nice"} 0
 {cpu="2",mode="softirq"} 5.09
 {cpu="2",mode="steal"} 0
 {cpu="2",mode="system"} 7.66
 {cpu="2",mode="user"} 13.08
 {cpu="20",mode="idle"} 6055.43
 {cpu="20",mode="iowait"} 2.08
 {cpu="20",mode="irq"} 0
 {cpu="20",mode="nice"} 0
 {cpu="20",mode="softirq"} 0
 {cpu="20",mode="steal"} 0
 {cpu="20",mode="system"} 9.23
 {cpu="20",mode="user"} 15.89
 {cpu="21",mode="idle"} 6076.14
 {cpu="21",mode="iowait"} 0.38
 {cpu="21",mode="irq"} 0
 {cpu="21",mode="nice"} 0
 {cpu="21",mode="softirq"} 0
 {cpu="21",mode="steal"} 0
 {cpu="21",mode="system"} 3.72
 {cpu="21",mode="user"} 5.97
 {cpu="22",mode="idle"} 6054.3
 {cpu="22",mode="iowait"} 2.41
 {cpu="22",mode="irq"} 0
 {cpu="22",mode="nice"} 0
 {cpu="22",mode="softirq"} 0.01
 {cpu="22",mode="steal"} 0
 {cpu="22",mode="system"} 10.25
 {cpu="22",mode="user"} 16.32
 {cpu="23",mode="idle"} 6074.66
 {cpu="23",mode="iowait"} 0.89
 {cpu="23",mode="irq"} 0
 {cpu="23",mode="nice"} 0
 {cpu="23",mode="softirq"} 0
 {cpu="23",mode="steal"} 0
 {cpu="23",mode="system"} 3.88
 {cpu="23",mode="user"} 6.44
 {cpu="24",mode="idle"} 6054.28
 {cpu="24",mode="iowait"} 1.68
 {cpu="24",mode="irq"} 0
 {cpu="24",mode="nice"} 0
 {cpu="24",mode="softirq"} 0
 {cpu="24",mode="steal"} 0
 {cpu="24",mode="system"} 10.28
 {cpu="24",mode="user"} 17.22
 {cpu="25",mode="idle"} 6078.39
 {cpu="25",mode="iowait"} 0.63
 {cpu="25",mode="irq"} 0
 {cpu="25",mode="nice"} 0
 {cpu="25",mode="softirq"} 0
 {cpu="25",mode="steal"} 0
 {cpu="25",mode="system"} 2.79
 {cpu="25",mode="user"} 4.72
 {cpu="26",mode="idle"} 6055.09
 {cpu="26",mode="iowait"} 1.28
 {cpu="26",mode="irq"} 0
 {cpu="26",mode="nice"} 0
 {cpu="26",mode="softirq"} 0
 {cpu="26",mode="steal"} 0
 {cpu="26",mode="system"} 9.45
 {cpu="26",mode="user"} 16.64
 {cpu="27",mode="idle"} 6078.35
 {cpu="27",mode="iowait"} 0.31
 {cpu="27",mode="irq"} 0
 {cpu="27",mode="nice"} 0
 {cpu="27",mode="softirq"} 0.02
 {cpu="27",mode="steal"} 0
 {cpu="27",mode="system"} 2.64
 {cpu="27",mode="user"} 4.85
 {cpu="3",mode="idle"} 6062.2
 {cpu="3",mode="iowait"} 14.57
 {cpu="3",mode="irq"} 0
 {cpu="3",mode="nice"} 0
 {cpu="3",mode="softirq"} 3.7
 {cpu="3",mode="steal"} 0
 {cpu="3",mode="system"} 4.22
 {cpu="3",mode="user"} 4.6
 {cpu="4",mode="idle"} 6052.24
 {cpu="4",mode="iowait"} 9.65
 {cpu="4",mode="irq"} 0
 {cpu="4",mode="nice"} 0
 {cpu="4",mode="softirq"} 3.07
 {cpu="4",mode="steal"} 0
 {cpu="4",mode="system"} 8.52
 {cpu="4",mode="user"} 12.18
 {cpu="5",mode="idle"} 6063.8
 {cpu="5",mode="iowait"} 10.08
 {cpu="5",mode="irq"} 0
 {cpu="5",mode="nice"} 0
 {cpu="5",mode="softirq"} 3.46
 {cpu="5",mode="steal"} 0
 {cpu="5",mode="system"} 5
 {cpu="5",mode="user"} 5.85
 {cpu="6",mode="idle"} 6044.72
 {cpu="6",mode="iowait"} 7.47
 {cpu="6",mode="irq"} 0
 {cpu="6",mode="nice"} 0
 {cpu="6",mode="softirq"} 2.42
 {cpu="6",mode="steal"} 0
 {cpu="6",mode="system"} 10.82
 {cpu="6",mode="user"} 19.02
 {cpu="7",mode="idle"} 6074.59
 {cpu="7",mode="iowait"} 1.04
 {cpu="7",mode="irq"} 0
 {cpu="7",mode="nice"} 0
 {cpu="7",mode="softirq"} 0.1
 {cpu="7",mode="steal"} 0
 {cpu="7",mode="system"} 3.69
 {cpu="7",mode="user"} 6.6
 {cpu="8",mode="idle"} 6054.38
 {cpu="8",mode="iowait"} 5
 {cpu="8",mode="irq"} 0
 {cpu="8",mode="nice"} 0
 {cpu="8",mode="softirq"} 0.02
 {cpu="8",mode="steal"} 0
 {cpu="8",mode="system"} 9.09
 {cpu="8",mode="user"} 14.26
 {cpu="9",mode="idle"} 6071.47
 {cpu="9",mode="iowait"} 6.16
 {cpu="9",mode="irq"} 0
 {cpu="9",mode="nice"} 0
 {cpu="9",mode="softirq"} 0.02
 {cpu="9",mode="steal"} 0
 {cpu="9",mode="system"} 3.98
 {cpu="9",mode="user"} 4.4
node_disk_discard_time_seconds_total|c|This is the total number of seconds spent by all discards.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0
 {device="sdd"} 0.368
 {device="sde"} 0
node_disk_discarded_sectors_total|c|The total number of sectors discarded successfully.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0
 {device="sdd"} 2.066646216e+09
 {device="sde"} 1036
node_disk_discards_completed_total|c|The total number of discards completed successfully.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0
 {device="sdd"} 7972
 {device="sde"} 4
node_disk_discards_merged_total|c|The total number of discards merged.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0
 {device="sdd"} 88
 {device="sde"} 0
node_disk_flush_requests_time_seconds_total|c|This is the total number of seconds spent by all flush requests.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0.001
 {device="sdd"} 71.129
 {device="sde"} 0.002
node_disk_flush_requests_total|c|The total number of flush requests completed successfully
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 1
 {device="sdd"} 532327
 {device="sde"} 5
node_disk_info|g|Info of /sys/block/<block_device>.
 {device="sda",major="8",minor="0",model="",path="",revision="",rotational="1",serial="",wwn=""} 1
 {device="sdb",major="8",minor="16",model="",path="",revision="",rotational="1",serial="",wwn=""} 1
 {device="sdc",major="8",minor="32",model="",path="",revision="",rotational="1",serial="",wwn=""} 1
 {device="sdd",major="8",minor="48",model="",path="",revision="",rotational="1",serial="",wwn=""} 1
 {device="sde",major="8",minor="64",model="",path="",revision="",rotational="1",serial="",wwn=""} 1
node_disk_io_now|g|The number of I/Os currently in progress.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0
 {device="sdd"} 0
 {device="sde"} 0
node_disk_io_time_seconds_total|c|Total seconds spent doing I/Os.
 {device="sda"} 0.232
 {device="sdb"} 0.016
 {device="sdc"} 0.008
 {device="sdd"} 129.048
 {device="sde"} 0.036000000000000004
node_disk_io_time_weighted_seconds_total|c|The weighted # of seconds spent doing I/Os.
 {device="sda"} 0.308
 {device="sdb"} 0.022
 {device="sdc"} 0.007
 {device="sdd"} 468.23400000000004
 {device="sde"} 0.145
node_disk_read_bytes_total|c|The total number of bytes read successfully.
 {device="sda"} 1.69206784e+08
 {device="sdb"} 5.18656e+06
 {device="sdc"} 1.347584e+06
 {device="sdd"} 1.152418816e+09
 {device="sde"} 5.4206464e+07
node_disk_read_time_seconds_total|c|The total number of seconds spent by all reads.
 {device="sda"} 0.308
 {device="sdb"} 0.022
 {device="sdc"} 0.003
 {device="sdd"} 44.204
 {device="sde"} 0.123
node_disk_reads_completed_total|c|The total number of reads completed successfully.
 {device="sda"} 862
 {device="sdb"} 94
 {device="sdc"} 52
 {device="sdd"} 37097
 {device="sde"} 269
node_disk_reads_merged_total|c|The total number of reads merged.
 {device="sda"} 862
 {device="sdb"} 121
 {device="sdc"} 0
 {device="sdd"} 15603
 {device="sde"} 6479
node_disk_write_time_seconds_total|c|This is the total number of seconds spent by all writes.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0.002
 {device="sdd"} 352.531
 {device="sde"} 0.02
node_disk_writes_completed_total|c|The total number of writes completed successfully.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 2
 {device="sdd"} 994538
 {device="sde"} 45
node_disk_writes_merged_total|c|The number of writes merged.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 0
 {device="sdd"} 448178
 {device="sde"} 2
node_disk_written_bytes_total|c|The total number of bytes written successfully.
 {device="sda"} 0
 {device="sdb"} 0
 {device="sdc"} 4096
 {device="sdd"} 2.8999028736e+10
 {device="sde"} 48128
node_entropy_available_bits|g|Bits of available entropy.
  256
node_entropy_pool_size_bits|g|Bits of entropy pool.
  256
node_exporter_build_info|g|A metric with a constant '1' value labeled by version, revision, branch, goversion from which node_exporter was built, and the goos and goarch for the build.
 {branch="HEAD",goarch="amd64",goos="linux",goversion="go1.27.4",revision="0192dd896337e6eeb5935024cd5d8aec431caf3a",tags="unknown",version="1.13.1"} 1
node_filefd_allocated|g|File descriptor statistics: allocated.
  998
node_filefd_maximum|g|File descriptor statistics: maximum.
  1.62262e+06
node_filesystem_avail_bytes|g|Filesystem space available to non-root users in bytes.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 1.00315283456e+12
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 1.00315283456e+12
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 1.00315283456e+12
node_filesystem_device_error|g|Whether an error occurred while getting statistics for the given device.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 0
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 0
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 0
node_filesystem_files|g|Filesystem total file nodes.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 6.7108864e+07
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 6.7108864e+07
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 6.7108864e+07
node_filesystem_files_free|g|Filesystem total free file nodes.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 6.6650236e+07
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 6.6650236e+07
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 6.6650236e+07
node_filesystem_free_bytes|g|Filesystem free space in bytes.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 1.058145189888e+12
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 1.058145189888e+12
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 1.058145189888e+12
node_filesystem_mount_info|g|Filesystem mount information.
 {device="/dev/sdd",major="8",minor="48",mountpoint="/etc/hostname"} 1
 {device="/dev/sdd",major="8",minor="48",mountpoint="/etc/hosts"} 1
 {device="/dev/sdd",major="8",minor="48",mountpoint="/etc/resolv.conf"} 1
node_filesystem_purgeable_bytes|g|Filesystem space available including purgeable space (MacOS specific).
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 0
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 0
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 0
node_filesystem_readonly|g|Filesystem read-only status.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 0
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 0
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 0
node_filesystem_size_bytes|g|Filesystem size in bytes.
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hostname"} 1.081101176832e+12
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/hosts"} 1.081101176832e+12
 {device="/dev/sdd",device_error="",fstype="ext4",mountpoint="/etc/resolv.conf"} 1.081101176832e+12
node_forks_total|c|Total number of forks.
  49765
node_intr_total|c|Total number of interrupts serviced.
  1.3080359e+07
node_kernel_hung_tasks_total|c|Total number of tasks that have been detected as hung since the system booted.
  0
node_load1|g|1m load average.
  0.74
node_load15|g|15m load average.
  0.31
node_load5|g|5m load average.
  0.41
node_memory_Active_anon_bytes|g|Memory information field Active_anon_bytes.
  4.8119808e+07
node_memory_Active_bytes|g|Memory information field Active_bytes.
  1.81735424e+08
node_memory_Active_file_bytes|g|Memory information field Active_file_bytes.
  1.33615616e+08
node_memory_AnonHugePages_bytes|g|Memory information field AnonHugePages_bytes.
  0
node_memory_AnonPages_bytes|g|Memory information field AnonPages_bytes.
  2.66637312e+08
node_memory_Bounce_bytes|g|Memory information field Bounce_bytes.
  0
node_memory_Buffers_bytes|g|Memory information field Buffers_bytes.
  1.1821056e+07
node_memory_Cached_bytes|g|Memory information field Cached_bytes.
  6.55966208e+08
node_memory_CommitLimit_bytes|g|Memory information field CommitLimit_bytes.
  1.2618596352e+10
node_memory_Committed_AS_bytes|g|Memory information field Committed_AS_bytes.
  2.987200512e+09
node_memory_DirectMap1G_bytes|g|Memory information field DirectMap1G_bytes.
  2.0401094656e+10
node_memory_DirectMap2M_bytes|g|Memory information field DirectMap2M_bytes.
  6.262095872e+09
node_memory_DirectMap4k_bytes|g|Memory information field DirectMap4k_bytes.
  5.9768832e+07
node_memory_Dirty_bytes|g|Memory information field Dirty_bytes.
  114688
node_memory_HardwareCorrupted_bytes|g|Memory information field HardwareCorrupted_bytes.
  0
node_memory_HugePages_Free|g|Memory information field HugePages_Free.
  0
node_memory_HugePages_Rsvd|g|Memory information field HugePages_Rsvd.
  0
node_memory_HugePages_Surp|g|Memory information field HugePages_Surp.
  0
node_memory_HugePages_Total|g|Memory information field HugePages_Total.
  0
node_memory_Hugepagesize_bytes|g|Memory information field Hugepagesize_bytes.
  2.097152e+06
node_memory_Inactive_anon_bytes|g|Memory information field Inactive_anon_bytes.
  3.07257344e+08
node_memory_Inactive_bytes|g|Memory information field Inactive_bytes.
  7.51751168e+08
node_memory_Inactive_file_bytes|g|Memory information field Inactive_file_bytes.
  4.44493824e+08
node_memory_KernelStack_bytes|g|Memory information field KernelStack_bytes.
  9.50272e+06
node_memory_Mapped_bytes|g|Memory information field Mapped_bytes.
  4.550656e+08
node_memory_MemAvailable_bytes|g|Memory information field MemAvailable_bytes.
  1.5622234112e+10
node_memory_MemFree_bytes|g|Memory information field MemFree_bytes.
  1.5221895168e+10
node_memory_MemTotal_bytes|g|Memory information field MemTotal_bytes.
  1.6647258112e+10
node_memory_Mlocked_bytes|g|Memory information field Mlocked_bytes.
  0
node_memory_NFS_Unstable_bytes|g|Memory information field NFS_Unstable_bytes.
  0
node_memory_PageTables_bytes|g|Memory information field PageTables_bytes.
  1.0305536e+07
node_memory_Percpu_bytes|g|Memory information field Percpu_bytes.
  1.245184e+07
node_memory_SReclaimable_bytes|g|Memory information field SReclaimable_bytes.
  2.742272e+07
node_memory_SUnreclaim_bytes|g|Memory information field SUnreclaim_bytes.
  1.01769216e+08
node_memory_ShmemHugePages_bytes|g|Memory information field ShmemHugePages_bytes.
  0
node_memory_ShmemPmdMapped_bytes|g|Memory information field ShmemPmdMapped_bytes.
  0
node_memory_Shmem_bytes|g|Memory information field Shmem_bytes.
  8.947712e+07
node_memory_Slab_bytes|g|Memory information field Slab_bytes.
  1.29191936e+08
node_memory_SwapCached_bytes|g|Memory information field SwapCached_bytes.
  0
node_memory_SwapFree_bytes|g|Memory information field SwapFree_bytes.
  4.294967296e+09
node_memory_SwapTotal_bytes|g|Memory information field SwapTotal_bytes.
  4.294967296e+09
node_memory_Unevictable_bytes|g|Memory information field Unevictable_bytes.
  0
node_memory_VmallocChunk_bytes|g|Memory information field VmallocChunk_bytes.
  0
node_memory_VmallocTotal_bytes|g|Memory information field VmallocTotal_bytes.
  3.5184372087808e+13
node_memory_VmallocUsed_bytes|g|Memory information field VmallocUsed_bytes.
  4.1402368e+07
node_memory_WritebackTmp_bytes|g|Memory information field WritebackTmp_bytes.
  0
node_memory_Writeback_bytes|g|Memory information field Writeback_bytes.
  0
node_netstat_Icmp6_InErrors|u|Statistic Icmp6InErrors.
  0
node_netstat_Icmp6_InMsgs|u|Statistic Icmp6InMsgs.
  0
node_netstat_Icmp6_OutMsgs|u|Statistic Icmp6OutMsgs.
  0
node_netstat_Icmp_InErrors|u|Statistic IcmpInErrors.
  0
node_netstat_Icmp_InMsgs|u|Statistic IcmpInMsgs.
  0
node_netstat_Icmp_OutMsgs|u|Statistic IcmpOutMsgs.
  0
node_netstat_Ip6_InOctets|u|Statistic Ip6InOctets.
  1032
node_netstat_Ip6_OutOctets|u|Statistic Ip6OutOctets.
  460
node_netstat_IpExt_InOctets|u|Statistic IpExtInOctets.
  0
node_netstat_IpExt_OutOctets|u|Statistic IpExtOutOctets.
  0
node_netstat_Ip_Forwarding|u|Statistic IpForwarding.
  1
node_netstat_TcpExt_ListenDrops|u|Statistic TcpExtListenDrops.
  0
node_netstat_TcpExt_ListenOverflows|u|Statistic TcpExtListenOverflows.
  0
node_netstat_TcpExt_SyncookiesFailed|u|Statistic TcpExtSyncookiesFailed.
  0
node_netstat_TcpExt_SyncookiesRecv|u|Statistic TcpExtSyncookiesRecv.
  0
node_netstat_TcpExt_SyncookiesSent|u|Statistic TcpExtSyncookiesSent.
  0
node_netstat_TcpExt_TCPOFOQueue|u|Statistic TcpExtTCPOFOQueue.
  0
node_netstat_TcpExt_TCPRcvQDrop|u|Statistic TcpExtTCPRcvQDrop.
  0
node_netstat_TcpExt_TCPSynRetrans|u|Statistic TcpExtTCPSynRetrans.
  0
node_netstat_TcpExt_TCPTimeouts|u|Statistic TcpExtTCPTimeouts.
  0
node_netstat_Tcp_ActiveOpens|u|Statistic TcpActiveOpens.
  1
node_netstat_Tcp_CurrEstab|u|Statistic TcpCurrEstab.
  2
node_netstat_Tcp_InErrs|u|Statistic TcpInErrs.
  0
node_netstat_Tcp_InSegs|u|Statistic TcpInSegs.
  5
node_netstat_Tcp_OutRsts|u|Statistic TcpOutRsts.
  0
node_netstat_Tcp_OutSegs|u|Statistic TcpOutSegs.
  5
node_netstat_Tcp_PassiveOpens|u|Statistic TcpPassiveOpens.
  1
node_netstat_Tcp_RetransSegs|u|Statistic TcpRetransSegs.
  0
node_netstat_Udp6_InDatagrams|u|Statistic Udp6InDatagrams.
  0
node_netstat_Udp6_InErrors|u|Statistic Udp6InErrors.
  0
node_netstat_Udp6_NoPorts|u|Statistic Udp6NoPorts.
  0
node_netstat_Udp6_OutDatagrams|u|Statistic Udp6OutDatagrams.
  0
node_netstat_Udp6_RcvbufErrors|u|Statistic Udp6RcvbufErrors.
  0
node_netstat_Udp6_SndbufErrors|u|Statistic Udp6SndbufErrors.
  0
node_netstat_UdpLite6_InErrors|u|Statistic UdpLite6InErrors.
  0
node_netstat_UdpLite_InErrors|u|Statistic UdpLiteInErrors.
  0
node_netstat_Udp_InDatagrams|u|Statistic UdpInDatagrams.
  0
node_netstat_Udp_InErrors|u|Statistic UdpInErrors.
  0
node_netstat_Udp_NoPorts|u|Statistic UdpNoPorts.
  0
node_netstat_Udp_OutDatagrams|u|Statistic UdpOutDatagrams.
  0
node_netstat_Udp_RcvbufErrors|u|Statistic UdpRcvbufErrors.
  0
node_netstat_Udp_SndbufErrors|u|Statistic UdpSndbufErrors.
  0
node_network_address_assign_type|g|Network device property: address_assign_type
 {device="eth0"} 3
 {device="lo"} 0
node_network_carrier|g|Network device property: carrier
 {device="eth0"} 1
 {device="lo"} 1
node_network_carrier_changes_total|c|Network device property: carrier_changes_total
 {device="eth0"} 2
 {device="lo"} 0
node_network_carrier_down_changes_total|c|Network device property: carrier_down_changes_total
 {device="eth0"} 1
 {device="lo"} 0
node_network_carrier_up_changes_total|c|Network device property: carrier_up_changes_total
 {device="eth0"} 1
 {device="lo"} 0
node_network_device_id|g|Network device property: device_id
 {device="eth0"} 0
 {device="lo"} 0
node_network_dormant|g|Network device property: dormant
 {device="eth0"} 0
 {device="lo"} 0
node_network_flags|g|Network device property: flags
 {device="eth0"} 4099
 {device="lo"} 9
node_network_iface_id|g|Network device property: iface_id
 {device="eth0"} 2
 {device="lo"} 1
node_network_iface_link|g|Network device property: iface_link
 {device="eth0"} 23
 {device="lo"} 1
node_network_iface_link_mode|g|Network device property: iface_link_mode
 {device="eth0"} 0
 {device="lo"} 0
node_network_info|g|Non-numeric data from /sys/class/net/<iface>, value is always 1.
 {address="00:00:00:00:00:00",adminstate="up",broadcast="00:00:00:00:00:00",device="lo",duplex="",ifalias="",operstate="unknown"} 1
 {address="ca:49:7d:d7:bc:36",adminstate="up",broadcast="ff:ff:ff:ff:ff:ff",device="eth0",duplex="full",ifalias="",operstate="up"} 1
node_network_mtu_bytes|g|Network device property: mtu_bytes
 {device="eth0"} 1500
 {device="lo"} 65536
node_network_name_assign_type|g|Network device property: name_assign_type
 {device="eth0"} 4
 {device="lo"} 2
node_network_net_dev_group|g|Network device property: net_dev_group
 {device="eth0"} 0
 {device="lo"} 0
node_network_protocol_type|g|Network device property: protocol_type
 {device="eth0"} 1
 {device="lo"} 772
node_network_receive_bytes_total|c|Network device statistic receive_bytes.
 {device="eth0"} 782
 {device="lo"} 460
node_network_receive_compressed_total|c|Network device statistic receive_compressed.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_drop_total|c|Network device statistic receive_drop.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_errs_total|c|Network device statistic receive_errs.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_fifo_total|c|Network device statistic receive_fifo.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_frame_total|c|Network device statistic receive_frame.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_multicast_total|c|Network device statistic receive_multicast.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_nohandler_total|c|Network device statistic receive_nohandler.
 {device="eth0"} 0
 {device="lo"} 0
node_network_receive_packets_total|c|Network device statistic receive_packets.
 {device="eth0"} 9
 {device="lo"} 5
node_network_speed_bytes|g|Network device property: speed_bytes
 {device="eth0"} 1.25e+09
node_network_transmit_bytes_total|c|Network device statistic transmit_bytes.
 {device="eth0"} 126
 {device="lo"} 460
node_network_transmit_carrier_total|c|Network device statistic transmit_carrier.
 {device="eth0"} 0
 {device="lo"} 0
node_network_transmit_colls_total|c|Network device statistic transmit_colls.
 {device="eth0"} 0
 {device="lo"} 0
node_network_transmit_compressed_total|c|Network device statistic transmit_compressed.
 {device="eth0"} 0
 {device="lo"} 0
node_network_transmit_drop_total|c|Network device statistic transmit_drop.
 {device="eth0"} 0
 {device="lo"} 0
node_network_transmit_errs_total|c|Network device statistic transmit_errs.
 {device="eth0"} 0
 {device="lo"} 0
node_network_transmit_fifo_total|c|Network device statistic transmit_fifo.
 {device="eth0"} 0
 {device="lo"} 0
node_network_transmit_packets_total|c|Network device statistic transmit_packets.
 {device="eth0"} 3
 {device="lo"} 5
node_network_transmit_queue_length|g|Network device property: transmit_queue_length
 {device="eth0"} 0
 {device="lo"} 1000
node_network_up|g|Value is 1 if operstate is 'up', 0 otherwise.
 {device="eth0"} 1
 {device="lo"} 0
node_nf_conntrack_entries|g|Number of currently allocated flow entries for connection tracking.
  0
node_nf_conntrack_entries_limit|g|Maximum size of connection tracking table.
  262144
node_nf_conntrack_stat_drop|g|Number of packets dropped due to conntrack failure.
  0
node_nf_conntrack_stat_early_drop|g|Number of dropped conntrack entries to make room for new ones, if maximum table size was reached.
  0
node_nf_conntrack_stat_found|g|Number of searched entries which were successful.
  0
node_nf_conntrack_stat_ignore|g|Number of packets seen which are already connected to a conntrack entry.
  0
node_nf_conntrack_stat_insert|g|Number of entries inserted into the list.
  0
node_nf_conntrack_stat_insert_failed|g|Number of entries for which list insertion was attempted but failed.
  0
node_nf_conntrack_stat_invalid|g|Number of packets seen which can not be tracked.
  0
node_nf_conntrack_stat_search_restart|g|Number of conntrack table lookups which had to be restarted due to hashtable resizes.
  0
node_os_info|g|A metric with a constant '1' value labeled by build_id, id, id_like, image_id, image_version, name, pretty_name, variant, variant_id, version, version_codename, version_id.
 {build_id="",id="ubuntu",id_like="debian",image_id="",image_version="",name="Ubuntu",pretty_name="Ubuntu 24.04.5 LTS",variant="",variant_id="",version="24.04.5 LTS (Noble Numbat)",version_codename="noble",version_id="24.04"} 1
node_os_version|g|Metric containing the major.minor part of the OS version.
 {id="ubuntu",id_like="debian",name="Ubuntu"} 24.04
node_pressure_cpu_waiting_seconds_total|c|Total time in seconds that processes have waited for CPU time
  3.523557
node_pressure_io_stalled_seconds_total|c|Total time in seconds no process could make progress due to IO congestion
  33.37113
node_pressure_io_waiting_seconds_total|c|Total time in seconds that processes have waited due to IO congestion
  33.629922
node_pressure_memory_stalled_seconds_total|c|Total time in seconds no process could make progress due to memory congestion
  0
node_pressure_memory_waiting_seconds_total|c|Total time in seconds that processes have waited for memory
  0
node_procs_blocked|g|Number of processes blocked waiting for I/O to complete.
  0
node_procs_running|g|Number of processes in runnable state.
  1
node_scrape_collector_duration_seconds|g|node_exporter: Duration of a collector scrape.
 {collector="arp"} 4.3637e-05
 {collector="bcache"} 4.35e-06
 {collector="bcachefs"} 7.778e-06
 {collector="bonding"} 4.798e-06
 {collector="btrfs"} 0.000105938
 {collector="conntrack"} 7.3418e-05
 {collector="cpu"} 0.000851917
 {collector="cpufreq"} 8.0217e-05
 {collector="diskstats"} 0.000353118
 {collector="dmi"} 2.89e-07
 {collector="dmmultipath"} 3.0757e-05
 {collector="edac"} 6.948e-06
 {collector="entropy"} 7.686e-05
 {collector="fibrechannel"} 8.664e-06
 {collector="filefd"} 1.4952e-05
 {collector="filesystem"} 0.003249824
 {collector="hwmon"} 6.177e-06
 {collector="infiniband"} 5.241e-06
 {collector="ipvs"} 3.853e-06
 {collector="kernel_hung"} 1.4983e-05
 {collector="loadavg"} 1.0617e-05
 {collector="mdadm"} 5.616e-06
 {collector="meminfo"} 8.9135e-05
 {collector="netclass"} 0.000387846
 {collector="netdev"} 0.000125253
 {collector="netstat"} 0.000238296
 {collector="nfs"} 9.87e-06
 {collector="nfsd"} 1.3348e-05
 {collector="nvme"} 6.071e-06
 {collector="os"} 0.00250757
 {collector="powersupplyclass"} 1.0798e-05
 {collector="pressure"} 6.7002e-05
 {collector="rapl"} 2.7958e-05
 {collector="schedstat"} 4.469e-06
 {collector="selinux"} 6.7153e-05
 {collector="sockstat"} 6.311e-05
 {collector="softnet"} 0.000148355
 {collector="stat"} 0.000146676
 {collector="tapestats"} 4.72e-06
 {collector="textfile"} 1.6003e-05
 {collector="thermal_zone"} 0.000551717
 {collector="time"} 3.8508e-05
 {collector="timex"} 6.441e-06
 {collector="udp_queues"} 4.9251e-05
 {collector="uname"} 5.022e-06
 {collector="vmstat"} 6.7233e-05
 {collector="watchdog"} 7.576e-06
 {collector="xfs"} 1.9081e-05
 {collector="zfs"} 1.1117e-05
node_scrape_collector_success|g|node_exporter: Whether a collector succeeded.
 {collector="arp"} 1
 {collector="bcache"} 1
 {collector="bcachefs"} 0
 {collector="bonding"} 0
 {collector="btrfs"} 1
 {collector="conntrack"} 1
 {collector="cpu"} 1
 {collector="cpufreq"} 1
 {collector="diskstats"} 1
 {collector="dmi"} 0
 {collector="dmmultipath"} 1
 {collector="edac"} 0
 {collector="entropy"} 1
 {collector="fibrechannel"} 1
 {collector="filefd"} 1
 {collector="filesystem"} 1
 {collector="hwmon"} 1
 {collector="infiniband"} 0
 {collector="ipvs"} 0
 {collector="kernel_hung"} 1
 {collector="loadavg"} 1
 {collector="mdadm"} 0
 {collector="meminfo"} 1
 {collector="netclass"} 1
 {collector="netdev"} 1
 {collector="netstat"} 1
 {collector="nfs"} 0
 {collector="nfsd"} 0
 {collector="nvme"} 1
 {collector="os"} 1
 {collector="powersupplyclass"} 1
 {collector="pressure"} 1
 {collector="rapl"} 0
 {collector="schedstat"} 0
 {collector="selinux"} 1
 {collector="sockstat"} 1
 {collector="softnet"} 1
 {collector="stat"} 1
 {collector="tapestats"} 0
 {collector="textfile"} 1
 {collector="thermal_zone"} 1
 {collector="time"} 1
 {collector="timex"} 1
 {collector="udp_queues"} 1
 {collector="uname"} 1
 {collector="vmstat"} 1
 {collector="watchdog"} 1
 {collector="xfs"} 1
 {collector="zfs"} 0
node_selinux_enabled|g|SELinux is enabled, 1 is true, 0 is false
  0
node_sockstat_FRAG6_inuse|g|Number of FRAG6 sockets in state inuse.
  0
node_sockstat_FRAG6_memory|g|Number of FRAG6 sockets in state memory.
  0
node_sockstat_FRAG_inuse|g|Number of FRAG sockets in state inuse.
  0
node_sockstat_FRAG_memory|g|Number of FRAG sockets in state memory.
  0
node_sockstat_RAW6_inuse|g|Number of RAW6 sockets in state inuse.
  0
node_sockstat_RAW_inuse|g|Number of RAW sockets in state inuse.
  0
node_sockstat_TCP6_inuse|g|Number of TCP6 sockets in state inuse.
  3
node_sockstat_TCP_alloc|g|Number of TCP sockets in state alloc.
  24
node_sockstat_TCP_inuse|g|Number of TCP sockets in state inuse.
  0
node_sockstat_TCP_mem|g|Number of TCP sockets in state mem.
  514
node_sockstat_TCP_mem_bytes|g|Number of TCP sockets in state mem_bytes.
  2.105344e+06
node_sockstat_TCP_orphan|g|Number of TCP sockets in state orphan.
  0
node_sockstat_TCP_tw|g|Number of TCP sockets in state tw.
  0
node_sockstat_UDP6_inuse|g|Number of UDP6 sockets in state inuse.
  0
node_sockstat_UDPLITE6_inuse|g|Number of UDPLITE6 sockets in state inuse.
  0
node_sockstat_UDPLITE_inuse|g|Number of UDPLITE sockets in state inuse.
  0
node_sockstat_UDP_inuse|g|Number of UDP sockets in state inuse.
  0
node_sockstat_UDP_mem|g|Number of UDP sockets in state mem.
  0
node_sockstat_UDP_mem_bytes|g|Number of UDP sockets in state mem_bytes.
  0
node_sockstat_sockets_used|g|Number of IPv4 sockets in use.
  5
node_softnet_backlog_len|g|Softnet backlog status
 {cpu="0"} 0
 {cpu="1"} 0
 {cpu="10"} 0
 {cpu="11"} 0
 {cpu="12"} 0
 {cpu="13"} 0
 {cpu="14"} 0
 {cpu="15"} 0
 {cpu="16"} 0
 {cpu="17"} 0
 {cpu="18"} 0
 {cpu="19"} 0
 {cpu="2"} 0
 {cpu="20"} 0
 {cpu="21"} 0
 {cpu="22"} 0
 {cpu="23"} 0
 {cpu="24"} 0
 {cpu="25"} 0
 {cpu="26"} 0
 {cpu="27"} 0
 {cpu="3"} 0
 {cpu="4"} 0
 {cpu="5"} 0
 {cpu="6"} 0
 {cpu="7"} 0
 {cpu="8"} 0
 {cpu="9"} 0
node_softnet_cpu_collision_total|c|Number of collision occur while obtaining device lock while transmitting
 {cpu="0"} 0
 {cpu="1"} 0
 {cpu="10"} 0
 {cpu="11"} 0
 {cpu="12"} 0
 {cpu="13"} 0
 {cpu="14"} 0
 {cpu="15"} 0
 {cpu="16"} 0
 {cpu="17"} 0
 {cpu="18"} 0
 {cpu="19"} 0
 {cpu="2"} 0
 {cpu="20"} 0
 {cpu="21"} 0
 {cpu="22"} 0
 {cpu="23"} 0
 {cpu="24"} 0
 {cpu="25"} 0
 {cpu="26"} 0
 {cpu="27"} 0
 {cpu="3"} 0
 {cpu="4"} 0
 {cpu="5"} 0
 {cpu="6"} 0
 {cpu="7"} 0
 {cpu="8"} 0
 {cpu="9"} 0
node_softnet_dropped_total|c|Number of dropped packets
 {cpu="0"} 0
 {cpu="1"} 0
 {cpu="10"} 0
 {cpu="11"} 0
 {cpu="12"} 0
 {cpu="13"} 0
 {cpu="14"} 0
 {cpu="15"} 0
 {cpu="16"} 0
 {cpu="17"} 0
 {cpu="18"} 0
 {cpu="19"} 0
 {cpu="2"} 0
 {cpu="20"} 0
 {cpu="21"} 0
 {cpu="22"} 0
 {cpu="23"} 0
 {cpu="24"} 0
 {cpu="25"} 0
 {cpu="26"} 0
 {cpu="27"} 0
 {cpu="3"} 0
 {cpu="4"} 0
 {cpu="5"} 0
 {cpu="6"} 0
 {cpu="7"} 0
 {cpu="8"} 0
 {cpu="9"} 0
node_softnet_flow_limit_count_total|c|Number of times flow limit has been reached
 {cpu="0"} 0
 {cpu="1"} 0
 {cpu="10"} 0
 {cpu="11"} 0
 {cpu="12"} 0
 {cpu="13"} 0
 {cpu="14"} 0
 {cpu="15"} 0
 {cpu="16"} 0
 {cpu="17"} 0
 {cpu="18"} 0
 {cpu="19"} 0
 {cpu="2"} 0
 {cpu="20"} 0
 {cpu="21"} 0
 {cpu="22"} 0
 {cpu="23"} 0
 {cpu="24"} 0
 {cpu="25"} 0
 {cpu="26"} 0
 {cpu="27"} 0
 {cpu="3"} 0
 {cpu="4"} 0
 {cpu="5"} 0
 {cpu="6"} 0
 {cpu="7"} 0
 {cpu="8"} 0
 {cpu="9"} 0
node_softnet_processed_total|c|Number of processed packets
 {cpu="0"} 177
 {cpu="1"} 556
 {cpu="10"} 121
 {cpu="11"} 28
 {cpu="12"} 141
 {cpu="13"} 8
 {cpu="14"} 129
 {cpu="15"} 50
 {cpu="16"} 456
 {cpu="17"} 575
 {cpu="18"} 205
 {cpu="19"} 70
 {cpu="2"} 210
 {cpu="20"} 202
 {cpu="21"} 58
 {cpu="22"} 126
 {cpu="23"} 19
 {cpu="24"} 152
 {cpu="25"} 69
 {cpu="26"} 340
 {cpu="27"} 1412
 {cpu="3"} 16
 {cpu="4"} 330
 {cpu="5"} 14
 {cpu="6"} 93
 {cpu="7"} 58
 {cpu="8"} 347
 {cpu="9"} 31
node_softnet_received_rps_total|c|Number of times cpu woken up received_rps
 {cpu="0"} 0
 {cpu="1"} 0
 {cpu="10"} 0
 {cpu="11"} 0
 {cpu="12"} 0
 {cpu="13"} 0
 {cpu="14"} 0
 {cpu="15"} 0
 {cpu="16"} 0
 {cpu="17"} 0
 {cpu="18"} 0
 {cpu="19"} 0
 {cpu="2"} 0
 {cpu="20"} 0
 {cpu="21"} 0
 {cpu="22"} 0
 {cpu="23"} 0
 {cpu="24"} 0
 {cpu="25"} 0
 {cpu="26"} 0
 {cpu="27"} 0
 {cpu="3"} 0
 {cpu="4"} 0
 {cpu="5"} 0
 {cpu="6"} 0
 {cpu="7"} 0
 {cpu="8"} 0
 {cpu="9"} 0
node_softnet_times_squeezed_total|c|Number of times processing packets ran out of quota
 {cpu="0"} 0
 {cpu="1"} 0
 {cpu="10"} 0
 {cpu="11"} 0
 {cpu="12"} 0
 {cpu="13"} 0
 {cpu="14"} 0
 {cpu="15"} 0
 {cpu="16"} 0
 {cpu="17"} 0
 {cpu="18"} 0
 {cpu="19"} 0
 {cpu="2"} 0
 {cpu="20"} 0
 {cpu="21"} 0
 {cpu="22"} 0
 {cpu="23"} 0
 {cpu="24"} 0
 {cpu="25"} 0
 {cpu="26"} 0
 {cpu="27"} 0
 {cpu="3"} 0
 {cpu="4"} 0
 {cpu="5"} 0
 {cpu="6"} 0
 {cpu="7"} 0
 {cpu="8"} 0
 {cpu="9"} 0
node_textfile_scrape_error|g|1 if there was an error opening or reading a file, 0 otherwise
  0
node_time_clocksource_available_info|g|Available clocksources read from '/sys/devices/system/clocksource'.
 {clocksource="acpi_pm",device="0"} 1
 {clocksource="hyperv_clocksource_msr",device="0"} 1
 {clocksource="hyperv_clocksource_tsc_page",device="0"} 1
 {clocksource="tsc",device="0"} 1
node_time_clocksource_current_info|g|Current clocksource read from '/sys/devices/system/clocksource'.
 {clocksource="tsc",device="0"} 1
node_time_seconds|g|System time in seconds since epoch (1970).
  1.798551837140198e+09
node_time_zone_offset_seconds|g|System time zone offset in seconds.
 {time_zone="UTC"} 0
node_timex_estimated_error_seconds|g|Estimated error in seconds.
  1e-06
node_timex_frequency_adjustment_ratio|g|Local clock frequency adjustment.
  0.9999999558868409
node_timex_loop_time_constant|g|Phase-locked loop time constant.
  2
node_timex_maxerror_seconds|g|Maximum error in seconds.
  0.003006
node_timex_offset_seconds|g|Time offset in between local system and reference clock.
  0
node_timex_pps_calibration_total|c|Pulse per second count of calibration intervals.
  0
node_timex_pps_error_total|c|Pulse per second count of calibration errors.
  0
node_timex_pps_frequency_hertz|g|Pulse per second frequency.
  0
node_timex_pps_jitter_seconds|g|Pulse per second jitter.
  0
node_timex_pps_jitter_total|c|Pulse per second count of jitter limit exceeded events.
  0
node_timex_pps_shift_seconds|g|Pulse per second interval duration.
  0
node_timex_pps_stability_exceeded_total|c|Pulse per second count of stability limit exceeded events.
  0
node_timex_pps_stability_hertz|g|Pulse per second stability, average of recent frequency changes.
  0
node_timex_status|g|Value of the status array bits.
  0
node_timex_sync_status|g|Is clock synchronized to a reliable server (1 = yes, 0 = no).
  1
node_timex_tai_offset_seconds|g|International Atomic Time (TAI) offset.
  37
node_timex_tick_seconds|g|Seconds between clock ticks.
  0.01
node_udp_queues|g|Number of allocated memory in the kernel for UDP datagrams in bytes.
 {ip="v4",queue="rx"} 0
 {ip="v4",queue="tx"} 0
 {ip="v6",queue="rx"} 0
 {ip="v6",queue="tx"} 0
node_uname_info|g|Labeled system information as provided by the uname system call.
 {domainname="localdomain",machine="x86_64",nodename="poste",release="6.18.58.1-microsoft-standard-WSL2",sysname="Linux",version="#1 SMP PREEMPT_DYNAMIC Tue Oct 27 00:24:11 UTC 2026"} 1
node_vmstat_oom_kill|u|/proc/vmstat information field oom_kill.
  0
node_vmstat_pgfault|u|/proc/vmstat information field pgfault.
  4.0560273e+07
node_vmstat_pgmajfault|u|/proc/vmstat information field pgmajfault.
  6754
node_vmstat_pgpgin|u|/proc/vmstat information field pgpgin.
  1.743666e+06
node_vmstat_pgpgout|u|/proc/vmstat information field pgpgout.
  2.8319415e+07
node_vmstat_pswpin|u|/proc/vmstat information field pswpin.
  0
node_vmstat_pswpout|u|/proc/vmstat information field pswpout.
  0
process_cpu_seconds_total|c|Total user and system CPU time spent in seconds.
  0
process_max_fds|g|Maximum number of open file descriptors.
  1.048576e+06
process_network_receive_bytes_total|c|Number of bytes received by the process over the network.
  0
process_network_transmit_bytes_total|c|Number of bytes sent by the process over the network.
  0
process_open_fds|g|Number of open file descriptors.
  8
process_resident_memory_bytes|g|Resident memory size in bytes.
  1.7526784e+07
process_start_time_seconds|g|Start time of the process since unix epoch in seconds.
  1.79855183434e+09
process_virtual_memory_bytes|g|Virtual memory size in bytes.
  1.306959872e+09
process_virtual_memory_max_bytes|g|Maximum amount of virtual memory available in bytes.
  1.8446744073709552e+19
promhttp_metric_handler_errors_total|c|Total number of internal errors encountered by the promhttp metric handler.
 {cause="encoding"} 0
 {cause="gathering"} 0
promhttp_metric_handler_requests_in_flight|g|Current number of scrapes being served.
  1
promhttp_metric_handler_requests_total|c|Total number of scrapes by HTTP status code.
 {code="200"} 0
 {code="500"} 0
 {code="503"} 0`,
  prom: `go_gc_cleanups_executed_cleanups_total|c|Approximate total count of cleanup functions (created by runtime.AddCleanup) executed by the runtime. Subtract /gc/cleanups/queued:cleanups to approximate cleanup queue length. Useful for detecting slow cleanups holding up the queue. Sourced from /gc/cleanups/executed:cleanups.
  0
go_gc_cleanups_queued_cleanups_total|c|Approximate total count of cleanup functions (created by runtime.AddCleanup) queued by the runtime for execution. Subtract from /gc/cleanups/executed:cleanups to approximate cleanup queue length. Useful for detecting slow cleanups holding up the queue. Sourced from /gc/cleanups/queued:cleanups.
  0
go_gc_cycles_automatic_gc_cycles_total|c|Count of completed GC cycles generated by the Go runtime. Sourced from /gc/cycles/automatic:gc-cycles.
  9
go_gc_cycles_forced_gc_cycles_total|c|Count of completed GC cycles forced by the application. Sourced from /gc/cycles/forced:gc-cycles.
  0
go_gc_cycles_total_gc_cycles_total|c|Count of all completed GC cycles. Sourced from /gc/cycles/total:gc-cycles.
  9
go_gc_duration_seconds|s|A summary of the wall-time pause (stop-the-world) duration in garbage collection cycles.
 {quantile="0"} 0.000129857
 {quantile="0.25"} 0.000139186
 {quantile="0.5"} 0.000170323
 {quantile="0.75"} 0.000328535
 {quantile="1"} 0.000621955
 _sum 0.002323708
 _count 9
go_gc_finalizers_executed_finalizers_total|c|Total count of finalizer functions (created by runtime.SetFinalizer) executed by the runtime. Subtract /gc/finalizers/queued:finalizers to approximate finalizer queue length. Useful for detecting finalizers overwhelming the queue, either by being too slow, or by there being too many of them. Sourced from /gc/finalizers/executed:finalizers.
  0
go_gc_finalizers_queued_finalizers_total|c|Total count of finalizer functions (created by runtime.SetFinalizer) and queued by the runtime for execution. Subtract from /gc/finalizers/executed:finalizers to approximate finalizer queue length. Useful for detecting slow finalizers holding up the queue. Sourced from /gc/finalizers/queued:finalizers.
  0
go_gc_gogc_percent|g|Heap size target percentage configured by the user, otherwise 100. This value is set by the GOGC environment variable, and the runtime/debug.SetGCPercent function. Sourced from /gc/gogc:percent.
  75
go_gc_gomemlimit_bytes|g|Go runtime memory limit configured by the user, otherwise math.MaxInt64. This value is set by the GOMEMLIMIT environment variable, and the runtime/debug.SetMemoryLimit function. Sourced from /gc/gomemlimit:bytes.
  1.49825323e+10
go_gc_heap_allocs_by_size_bytes|h|Distribution of heap allocations by approximate size. Bucket counts increase monotonically. Note that this does not include tiny objects as defined by /gc/heap/tiny/allocs:objects, only tiny blocks. Sourced from /gc/heap/allocs-by-size:bytes.
 _bucket{le="8.999999999999998"} 18930
 _bucket{le="24.999999999999996"} 191824
 _bucket{le="64.99999999999999"} 333190
 _bucket{le="144.99999999999997"} 384255
 _bucket{le="320.99999999999994"} 462398
 _bucket{le="704.9999999999999"} 470279
 _bucket{le="1536.9999999999998"} 477105
 _bucket{le="3200.9999999999995"} 477610
 _bucket{le="6528.999999999999"} 479911
 _bucket{le="13568.999999999998"} 480127
 _bucket{le="27264.999999999996"} 480238
 _bucket{le="+Inf"} 480357
 _sum 8.659564e+07
 _count 480357
go_gc_heap_allocs_bytes_total|c|Cumulative sum of memory allocated to the heap by the application. Sourced from /gc/heap/allocs:bytes.
  8.659564e+07
go_gc_heap_allocs_objects_total|c|Cumulative count of heap allocations triggered by the application. Note that this does not include tiny objects as defined by /gc/heap/tiny/allocs:objects, only tiny blocks. Sourced from /gc/heap/allocs:objects.
  480357
go_gc_heap_frees_by_size_bytes|h|Distribution of freed heap allocations by approximate size. Bucket counts increase monotonically. Note that this does not include tiny objects as defined by /gc/heap/tiny/allocs:objects, only tiny blocks. Sourced from /gc/heap/frees-by-size:bytes.
 _bucket{le="8.999999999999998"} 17180
 _bucket{le="24.999999999999996"} 178203
 _bucket{le="64.99999999999999"} 266860
 _bucket{le="144.99999999999997"} 304700
 _bucket{le="320.99999999999994"} 360223
 _bucket{le="704.9999999999999"} 366713
 _bucket{le="1536.9999999999998"} 372908
 _bucket{le="3200.9999999999995"} 373099
 _bucket{le="6528.999999999999"} 375152
 _bucket{le="13568.999999999998"} 375266
 _bucket{le="27264.999999999996"} 375330
 _bucket{le="+Inf"} 375379
 _sum 5.3278584e+07
 _count 375379
go_gc_heap_frees_bytes_total|c|Cumulative sum of heap memory freed by the garbage collector. Sourced from /gc/heap/frees:bytes.
  5.3278584e+07
go_gc_heap_frees_objects_total|c|Cumulative count of heap allocations whose storage was freed by the garbage collector. Note that this does not include tiny objects as defined by /gc/heap/tiny/allocs:objects, only tiny blocks. Sourced from /gc/heap/frees:objects.
  375379
go_gc_heap_goal_bytes|g|Heap size target for the end of the GC cycle. Sourced from /gc/heap/goal:bytes.
  3.5496615e+07
go_gc_heap_live_bytes|g|Heap memory occupied by live objects that were marked by the previous GC. Sourced from /gc/heap/live:bytes.
  1.994696e+07
go_gc_heap_objects_objects|g|Number of objects, live or unswept, occupying heap memory. Sourced from /gc/heap/objects:objects.
  104978
go_gc_heap_tiny_allocs_objects_total|c|Count of small allocations that are packed together into blocks. These allocations are counted separately from other allocations because each individual allocation is not tracked by the runtime, only their block. Each block is already accounted for in allocs-by-size and frees-by-size. Sourced from /gc/heap/tiny/allocs:objects.
  36328
go_gc_limiter_last_enabled_gc_cycle|g|GC cycle the last time the GC CPU limiter was enabled. This metric is useful for diagnosing the root cause of an out-of-memory error, because the limiter trades memory for CPU time when the GC's CPU time gets too high. This is most likely to occur with use of SetMemoryLimit. The first GC cycle is cycle 1, so a value of 0 indicates that it was never enabled. Sourced from /gc/limiter/last-enabled:gc-cycle.
  0
go_gc_pauses_seconds|h|Deprecated. Prefer the identical /sched/pauses/total/gc:seconds. Sourced from /gc/pauses:seconds.
 _bucket{le="6.399999999999999e-08"} 0
 _bucket{le="6.399999999999999e-07"} 0
 _bucket{le="7.167999999999999e-06"} 2
 _bucket{le="8.191999999999999e-05"} 6
 _bucket{le="0.0009175039999999999"} 18
 _bucket{le="0.010485759999999998"} 18
 _bucket{le="0.11744051199999998"} 18
 _bucket{le="+Inf"} 18
 _sum 0.001012992
 _count 18
go_gc_scan_globals_bytes|g|The total amount of global variable space that is scannable. Sourced from /gc/scan/globals:bytes.
  749770
go_gc_scan_heap_bytes|g|The total amount of heap space that is scannable. Sourced from /gc/scan/heap:bytes.
  2.128384e+07
go_gc_scan_stack_bytes|g|The number of bytes of stack that were scanned last GC cycle. Sourced from /gc/scan/stack:bytes.
  36144
go_gc_scan_total_bytes|g|The total amount space that is scannable. Sum of all metrics in /gc/scan. Sourced from /gc/scan/total:bytes.
  2.2069754e+07
go_gc_stack_starting_size_bytes|g|The stack size of new goroutines. Sourced from /gc/stack/starting-size:bytes.
  2048
go_goroutines|g|Number of goroutines that currently exist.
  30
go_info|g|Information about the Go environment.
 {version="go1.27.4"} 1
go_memstats_alloc_bytes|g|Number of bytes allocated in heap and currently in use. Equals to /memory/classes/heap/objects:bytes.
  3.3317056e+07
go_memstats_alloc_bytes_total|c|Total number of bytes allocated in heap until now, even if released already. Equals to /gc/heap/allocs:bytes.
  8.659564e+07
go_memstats_buck_hash_sys_bytes|g|Number of bytes used by the profiling bucket hash table. Equals to /memory/classes/profiling/buckets:bytes.
  1.491134e+06
go_memstats_frees_total|c|Total number of heap objects frees. Equals to /gc/heap/frees:objects + /gc/heap/tiny/allocs:objects.
  411707
go_memstats_gc_sys_bytes|g|Number of bytes used for garbage collection system metadata. Equals to /memory/classes/metadata/other:bytes.
  4.098288e+06
go_memstats_heap_alloc_bytes|g|Number of heap bytes allocated and currently in use, same as go_memstats_alloc_bytes. Equals to /memory/classes/heap/objects:bytes.
  3.3317056e+07
go_memstats_heap_idle_bytes|g|Number of heap bytes waiting to be used. Equals to /memory/classes/heap/released:bytes + /memory/classes/heap/free:bytes.
  7.053312e+06
go_memstats_heap_inuse_bytes|g|Number of heap bytes that are in use. Equals to /memory/classes/heap/objects:bytes + /memory/classes/heap/unused:bytes
  3.764224e+07
go_memstats_heap_objects|g|Number of currently allocated objects. Equals to /gc/heap/objects:objects.
  104978
go_memstats_heap_released_bytes|g|Number of heap bytes released to OS. Equals to /memory/classes/heap/released:bytes.
  1.277952e+06
go_memstats_heap_sys_bytes|g|Number of heap bytes obtained from system. Equals to /memory/classes/heap/objects:bytes + /memory/classes/heap/unused:bytes + /memory/classes/heap/released:bytes + /memory/classes/heap/free:bytes.
  4.4695552e+07
go_memstats_last_gc_time_seconds|g|Number of seconds since 1970 of last garbage collection.
  1.7985518890208516e+09
go_memstats_mallocs_total|c|Total number of heap objects allocated, both live and gc-ed. Semantically a counter version for go_memstats_heap_objects gauge. Equals to /gc/heap/allocs:objects + /gc/heap/tiny/allocs:objects.
  516685
go_memstats_mcache_inuse_bytes|g|Number of bytes in use by mcache structures. Equals to /memory/classes/metadata/mcache/inuse:bytes.
  64288
go_memstats_mcache_sys_bytes|g|Number of bytes used for mcache structures obtained from system. Equals to /memory/classes/metadata/mcache/inuse:bytes + /memory/classes/metadata/mcache/free:bytes.
  64288
go_memstats_mspan_inuse_bytes|g|Number of bytes in use by mspan structures. Equals to /memory/classes/metadata/mspan/inuse:bytes.
  494080
go_memstats_mspan_sys_bytes|g|Number of bytes used for mspan structures obtained from system. Equals to /memory/classes/metadata/mspan/inuse:bytes + /memory/classes/metadata/mspan/free:bytes.
  587520
go_memstats_next_gc_bytes|g|Number of heap bytes when next garbage collection will take place. Equals to /gc/heap/goal:bytes.
  3.5496615e+07
go_memstats_other_sys_bytes|g|Number of bytes used for other system allocations. Equals to /memory/classes/other:bytes.
  3.11225e+06
go_memstats_stack_inuse_bytes|g|Number of bytes obtained from system for stack allocator in non-CGO environments. Equals to /memory/classes/heap/stacks:bytes.
  1.441792e+06
go_memstats_stack_sys_bytes|g|Number of bytes obtained from system for stack allocator. Equals to /memory/classes/heap/stacks:bytes + /memory/classes/os-stacks:bytes.
  1.441792e+06
go_memstats_sys_bytes|g|Number of bytes obtained from system. Equals to /memory/classes/total:byte.
  5.5490824e+07
go_sched_gomaxprocs_threads|g|The current runtime.GOMAXPROCS setting, or the number of operating system threads that can execute user-level Go code simultaneously. Sourced from /sched/gomaxprocs:threads.
  28
go_sched_goroutines_created_goroutines_total|c|Count of goroutines created since program start. Sourced from /sched/goroutines-created:goroutines.
  678
go_sched_goroutines_goroutines|g|Count of live goroutines. Sourced from /sched/goroutines:goroutines.
  65
go_sched_goroutines_not_in_go_goroutines|g|Approximate count of goroutines running or blocked in a system call or cgo call. Not guaranteed to add up to /sched/goroutines:goroutines with other goroutine metrics. Sourced from /sched/goroutines/not-in-go:goroutines.
  1
go_sched_goroutines_runnable_goroutines|g|Approximate count of goroutines ready to execute, but not executing. Not guaranteed to add up to /sched/goroutines:goroutines with other goroutine metrics. Sourced from /sched/goroutines/runnable:goroutines.
  0
go_sched_goroutines_running_goroutines|g|Approximate count of goroutines executing. Always less than or equal to /sched/gomaxprocs:threads. Not guaranteed to add up to /sched/goroutines:goroutines with other goroutine metrics. Sourced from /sched/goroutines/running:goroutines.
  4
go_sched_goroutines_waiting_goroutines|g|Approximate count of goroutines waiting on a resource (I/O or sync primitives). Not guaranteed to add up to /sched/goroutines:goroutines with other goroutine metrics. Sourced from /sched/goroutines/waiting:goroutines.
  60
go_sched_latencies_seconds|h|Distribution of the time goroutines have spent in the scheduler in a runnable state before actually running. Bucket counts increase monotonically. Sourced from /sched/latencies:seconds.
 _bucket{le="6.399999999999999e-08"} 104
 _bucket{le="6.399999999999999e-07"} 316
 _bucket{le="7.167999999999999e-06"} 330
 _bucket{le="8.191999999999999e-05"} 424
 _bucket{le="0.0009175039999999999"} 434
 _bucket{le="0.010485759999999998"} 434
 _bucket{le="0.11744051199999998"} 434
 _bucket{le="+Inf"} 434
 _sum 0.0015155199999999998
 _count 434
go_sched_pauses_stopping_gc_seconds|h|Distribution of individual GC-related stop-the-world stopping latencies. This is the time it takes from deciding to stop the world until all Ps are stopped. This is a subset of the total GC-related stop-the-world time (/sched/pauses/total/gc:seconds). During this time, some threads may be executing. Bucket counts increase monotonically. Sourced from /sched/pauses/stopping/gc:seconds.
 _bucket{le="6.399999999999999e-08"} 0
 _bucket{le="6.399999999999999e-07"} 0
 _bucket{le="7.167999999999999e-06"} 10
 _bucket{le="8.191999999999999e-05"} 14
 _bucket{le="0.0009175039999999999"} 18
 _bucket{le="0.010485759999999998"} 18
 _bucket{le="0.11744051199999998"} 18
 _bucket{le="+Inf"} 18
 _sum 0.000362752
 _count 18
go_sched_pauses_stopping_other_seconds|h|Distribution of individual non-GC-related stop-the-world stopping latencies. This is the time it takes from deciding to stop the world until all Ps are stopped. This is a subset of the total non-GC-related stop-the-world time (/sched/pauses/total/other:seconds). During this time, some threads may be executing. Bucket counts increase monotonically. Sourced from /sched/pauses/stopping/other:seconds.
 _bucket{le="6.399999999999999e-08"} 0
 _bucket{le="6.399999999999999e-07"} 0
 _bucket{le="7.167999999999999e-06"} 0
 _bucket{le="8.191999999999999e-05"} 0
 _bucket{le="0.0009175039999999999"} 0
 _bucket{le="0.010485759999999998"} 0
 _bucket{le="0.11744051199999998"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
go_sched_pauses_total_gc_seconds|h|Distribution of individual GC-related stop-the-world pause latencies. This is the time from deciding to stop the world until the world is started again. Some of this time is spent getting all threads to stop (this is measured directly in /sched/pauses/stopping/gc:seconds), during which some threads may still be running. Bucket counts increase monotonically. Sourced from /sched/pauses/total/gc:seconds.
 _bucket{le="6.399999999999999e-08"} 0
 _bucket{le="6.399999999999999e-07"} 0
 _bucket{le="7.167999999999999e-06"} 2
 _bucket{le="8.191999999999999e-05"} 6
 _bucket{le="0.0009175039999999999"} 18
 _bucket{le="0.010485759999999998"} 18
 _bucket{le="0.11744051199999998"} 18
 _bucket{le="+Inf"} 18
 _sum 0.001012992
 _count 18
go_sched_pauses_total_other_seconds|h|Distribution of individual non-GC-related stop-the-world pause latencies. This is the time from deciding to stop the world until the world is started again. Some of this time is spent getting all threads to stop (measured directly in /sched/pauses/stopping/other:seconds). Bucket counts increase monotonically. Sourced from /sched/pauses/total/other:seconds.
 _bucket{le="6.399999999999999e-08"} 0
 _bucket{le="6.399999999999999e-07"} 0
 _bucket{le="7.167999999999999e-06"} 0
 _bucket{le="8.191999999999999e-05"} 0
 _bucket{le="0.0009175039999999999"} 0
 _bucket{le="0.010485759999999998"} 0
 _bucket{le="0.11744051199999998"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
go_sched_threads_total_threads|g|The current count of live threads that are owned by the Go runtime. Sourced from /sched/threads/total:threads.
  19
go_sync_mutex_wait_total_seconds_total|c|Approximate cumulative time goroutines have spent blocked on a sync.Mutex, sync.RWMutex, or runtime-internal lock. This metric is useful for identifying global changes in lock contention. Collect a mutex or block profile using the runtime/pprof package for more detailed contention data. Sourced from /sync/mutex/wait/total:seconds.
  0.002845344
go_threads|g|Number of OS threads created.
  19
net_conntrack_dialer_conn_attempted_total|c|Total number of connections attempted by the given dialer a given name.
 {dialer_name="default"} 0
 {dialer_name="node"} 0
net_conntrack_dialer_conn_closed_total|c|Total number of connections closed which originated from the dialer of a given name.
 {dialer_name="default"} 0
 {dialer_name="node"} 0
net_conntrack_dialer_conn_established_total|c|Total number of connections successfully established by the given dialer a given name.
 {dialer_name="default"} 0
 {dialer_name="node"} 0
net_conntrack_dialer_conn_failed_total|c|Total number of connections failed to dial by the dialer a given name.
 {dialer_name="default",reason="refused"} 0
 {dialer_name="default",reason="resolution"} 0
 {dialer_name="default",reason="timeout"} 0
 {dialer_name="default",reason="unknown"} 0
 {dialer_name="node",reason="refused"} 0
 {dialer_name="node",reason="resolution"} 0
 {dialer_name="node",reason="timeout"} 0
 {dialer_name="node",reason="unknown"} 0
net_conntrack_listener_conn_accepted_total|c|Total number of connections opened to the listener of a given name.
 {listener_name="http"} 26
net_conntrack_listener_conn_closed_total|c|Total number of connections closed that were made to the listener of a given name.
 {listener_name="http"} 25
process_cpu_seconds_total|c|Total user and system CPU time spent in seconds.
  0.19
process_max_fds|g|Maximum number of open file descriptors.
  1.048576e+06
process_network_receive_bytes_total|c|Number of bytes received by the process over the network.
  200
process_network_transmit_bytes_total|c|Number of bytes sent by the process over the network.
  200
process_open_fds|g|Number of open file descriptors.
  12
process_resident_memory_bytes|g|Resident memory size in bytes.
  1.04988672e+08
process_start_time_seconds|g|Start time of the process since unix epoch in seconds.
  1.79855188505e+09
process_virtual_memory_bytes|g|Virtual memory size in bytes.
  1.40304384e+09
process_virtual_memory_max_bytes|g|Maximum amount of virtual memory available in bytes.
  1.8446744073709552e+19
prometheus_api_notification_active_subscribers|g|The current number of active notification subscribers.
  0
prometheus_api_notification_updates_dropped_total|c|Total number of notification updates dropped.
  0
prometheus_api_notification_updates_sent_total|c|Total number of notification updates sent.
  0
prometheus_build_info|g|A metric with a constant '1' value labeled by version, revision, branch, goversion from which prometheus was built, and the goos and goarch for the build.
 {branch="HEAD",goarch="amd64",goos="linux",goversion="go1.27.4",revision="09044a3c117f4690a75518ae0ef591a9c7181939",tags="netgo,builtinassets",version="3.17.0"} 1
prometheus_config_last_reload_success_timestamp_seconds|g|Timestamp of the last successful configuration reload.
  1.798551885889377e+09
prometheus_config_last_reload_successful|g|Whether the last configuration reload attempt was successful.
  1
prometheus_engine_queries|g|The current number of queries being executed or waiting.
  0
prometheus_engine_queries_concurrent_max|g|The max number of concurrent queries.
  20
prometheus_engine_query_duration_histogram_seconds|h|The duration of various parts of PromQL query execution.
 _bucket{slice="inner_eval",le="0.01"} 8
 _bucket{slice="inner_eval",le="0.1"} 8
 _bucket{slice="inner_eval",le="1"} 8
 _bucket{slice="inner_eval",le="10"} 8
 _bucket{slice="inner_eval",le="+Inf"} 8
 _sum{slice="inner_eval"} 0.000156827
 _count{slice="inner_eval"} 8
 _bucket{slice="prepare_time",le="0.01"} 8
 _bucket{slice="prepare_time",le="0.1"} 8
 _bucket{slice="prepare_time",le="1"} 8
 _bucket{slice="prepare_time",le="10"} 8
 _bucket{slice="prepare_time",le="+Inf"} 8
 _sum{slice="prepare_time"} 5.2520999999999994e-05
 _count{slice="prepare_time"} 8
 _bucket{slice="queue_time",le="0.01"} 30
 _bucket{slice="queue_time",le="0.1"} 30
 _bucket{slice="queue_time",le="1"} 30
 _bucket{slice="queue_time",le="10"} 30
 _bucket{slice="queue_time",le="+Inf"} 30
 _sum{slice="queue_time"} 0.000362449
 _count{slice="queue_time"} 30
 _bucket{slice="result_sort",le="0.01"} 0
 _bucket{slice="result_sort",le="0.1"} 0
 _bucket{slice="result_sort",le="1"} 0
 _bucket{slice="result_sort",le="10"} 0
 _bucket{slice="result_sort",le="+Inf"} 0
 _sum{slice="result_sort"} 0
 _count{slice="result_sort"} 0
prometheus_engine_query_duration_seconds|s|Query timings
 {slice="inner_eval",quantile="0.5"} 4.267e-06
 {slice="inner_eval",quantile="0.9"} 4.427e-05
 {slice="inner_eval",quantile="0.99"} 4.427e-05
 _sum{slice="inner_eval"} 0.00015517899999999997
 _count{slice="inner_eval"} 8
 {slice="prepare_time",quantile="0.5"} 5.983e-06
 {slice="prepare_time",quantile="0.9"} 8.488e-06
 {slice="prepare_time",quantile="0.99"} 8.488e-06
 _sum{slice="prepare_time"} 5.0325000000000004e-05
 _count{slice="prepare_time"} 8
 {slice="queue_time",quantile="0.5"} 1.0917e-05
 {slice="queue_time",quantile="0.9"} 2.3375e-05
 {slice="queue_time",quantile="0.99"} 3.6979e-05
 _sum{slice="queue_time"} 0.000339464
 _count{slice="queue_time"} 30
 {slice="result_sort",quantile="0.5"} NaN
 {slice="result_sort",quantile="0.9"} NaN
 {slice="result_sort",quantile="0.99"} NaN
 _sum{slice="result_sort"} 0
 _count{slice="result_sort"} 0
prometheus_engine_query_log_enabled|g|State of the query log.
  0
prometheus_engine_query_log_failures_total|c|The number of query log failures.
  0
prometheus_engine_query_samples_read_total|c|The total number of samples read by all queries (only new points per step for range-vector).
  0
prometheus_engine_query_samples_total|c|The total number of samples loaded by all queries (full window per step for range-vector).
  0
prometheus_http_request_duration_seconds|h|Histogram of latencies for HTTP requests.
 _bucket{handler="/-/reload",le="0.1"} 2
 _bucket{handler="/-/reload",le="0.2"} 2
 _bucket{handler="/-/reload",le="0.4"} 2
 _bucket{handler="/-/reload",le="1"} 2
 _bucket{handler="/-/reload",le="3"} 2
 _bucket{handler="/-/reload",le="8"} 2
 _bucket{handler="/-/reload",le="20"} 2
 _bucket{handler="/-/reload",le="60"} 2
 _bucket{handler="/-/reload",le="120"} 2
 _bucket{handler="/-/reload",le="+Inf"} 2
 _sum{handler="/-/reload"} 1.8894e-05
 _count{handler="/-/reload"} 2
 _bucket{handler="/api/v1/query",le="0.1"} 22
 _bucket{handler="/api/v1/query",le="0.2"} 22
 _bucket{handler="/api/v1/query",le="0.4"} 22
 _bucket{handler="/api/v1/query",le="1"} 22
 _bucket{handler="/api/v1/query",le="3"} 22
 _bucket{handler="/api/v1/query",le="8"} 22
 _bucket{handler="/api/v1/query",le="20"} 22
 _bucket{handler="/api/v1/query",le="60"} 22
 _bucket{handler="/api/v1/query",le="120"} 22
 _bucket{handler="/api/v1/query",le="+Inf"} 22
 _sum{handler="/api/v1/query"} 0.009321333000000001
 _count{handler="/api/v1/query"} 22
prometheus_http_requests_total|c|Counter of HTTP requests.
 {code="200",handler="/"} 0
 {code="200",handler="/-/healthy"} 0
 {code="200",handler="/-/quit"} 0
 {code="200",handler="/-/ready"} 0
 {code="200",handler="/-/reload"} 0
 {code="200",handler="/alertmanager-discovery"} 0
 {code="200",handler="/alerts"} 0
 {code="200",handler="/api/v1/*path"} 0
 {code="200",handler="/api/v1/admin/tsdb/clean_tombstones"} 0
 {code="200",handler="/api/v1/admin/tsdb/delete_series"} 0
 {code="200",handler="/api/v1/admin/tsdb/snapshot"} 0
 {code="200",handler="/api/v1/alertmanagers"} 0
 {code="200",handler="/api/v1/alerts"} 0
 {code="200",handler="/api/v1/features"} 0
 {code="200",handler="/api/v1/format_query"} 0
 {code="200",handler="/api/v1/label/:name/values"} 0
 {code="200",handler="/api/v1/labels"} 0
 {code="200",handler="/api/v1/metadata"} 0
 {code="200",handler="/api/v1/notifications"} 0
 {code="200",handler="/api/v1/notifications/live"} 0
 {code="200",handler="/api/v1/openapi.yaml"} 0
 {code="200",handler="/api/v1/otlp/v1/metrics"} 0
 {code="200",handler="/api/v1/parse_query"} 0
 {code="200",handler="/api/v1/query"} 8
 {code="200",handler="/api/v1/query_exemplars"} 0
 {code="200",handler="/api/v1/query_range"} 0
 {code="200",handler="/api/v1/read"} 0
 {code="200",handler="/api/v1/rules"} 0
 {code="200",handler="/api/v1/scrape_pools"} 0
 {code="200",handler="/api/v1/scrape_pools/config"} 0
 {code="200",handler="/api/v1/search/label_names"} 0
 {code="200",handler="/api/v1/search/label_values"} 0
 {code="200",handler="/api/v1/search/metric_names"} 0
 {code="200",handler="/api/v1/series"} 0
 {code="200",handler="/api/v1/status/buildinfo"} 0
 {code="200",handler="/api/v1/status/config"} 0
 {code="200",handler="/api/v1/status/flags"} 0
 {code="200",handler="/api/v1/status/runtimeinfo"} 0
 {code="200",handler="/api/v1/status/self_metrics"} 0
 {code="200",handler="/api/v1/status/tsdb"} 0
 {code="200",handler="/api/v1/status/tsdb/blocks"} 0
 {code="200",handler="/api/v1/status/walreplay"} 0
 {code="200",handler="/api/v1/targets"} 0
 {code="200",handler="/api/v1/targets/metadata"} 0
 {code="200",handler="/api/v1/targets/relabel_steps"} 0
 {code="200",handler="/api/v1/write"} 0
 {code="200",handler="/assets/*filepath"} 0
 {code="200",handler="/config"} 0
 {code="200",handler="/consoles/*filepath"} 0
 {code="200",handler="/debug/*subpath"} 0
 {code="200",handler="/favicon.ico"} 0
 {code="200",handler="/favicon.svg"} 0
 {code="200",handler="/federate"} 0
 {code="200",handler="/flags"} 0
 {code="200",handler="/graph"} 0
 {code="200",handler="/manifest.json"} 0
 {code="200",handler="/metrics"} 0
 {code="200",handler="/query"} 0
 {code="200",handler="/rules"} 0
 {code="200",handler="/service-discovery"} 0
 {code="200",handler="/status"} 0
 {code="200",handler="/targets"} 0
 {code="200",handler="/tsdb-status"} 0
 {code="200",handler="/version"} 0
 {code="400",handler="/api/v1/query"} 14
 {code="405",handler="/-/reload"} 2
prometheus_http_response_size_bytes|h|Histogram of response size for HTTP requests.
 _bucket{handler="/-/reload",le="100"} 2
 _bucket{handler="/-/reload",le="1000"} 2
 _bucket{handler="/-/reload",le="10000"} 2
 _bucket{handler="/-/reload",le="100000"} 2
 _bucket{handler="/-/reload",le="1e+06"} 2
 _bucket{handler="/-/reload",le="1e+07"} 2
 _bucket{handler="/-/reload",le="1e+08"} 2
 _bucket{handler="/-/reload",le="1e+09"} 2
 _bucket{handler="/-/reload",le="+Inf"} 2
 _sum{handler="/-/reload"} 66
 _count{handler="/-/reload"} 2
 _bucket{handler="/api/v1/query",le="100"} 8
 _bucket{handler="/api/v1/query",le="1000"} 22
 _bucket{handler="/api/v1/query",le="10000"} 22
 _bucket{handler="/api/v1/query",le="100000"} 22
 _bucket{handler="/api/v1/query",le="1e+06"} 22
 _bucket{handler="/api/v1/query",le="1e+07"} 22
 _bucket{handler="/api/v1/query",le="1e+08"} 22
 _bucket{handler="/api/v1/query",le="1e+09"} 22
 _bucket{handler="/api/v1/query",le="+Inf"} 22
 _sum{handler="/api/v1/query"} 2665
 _count{handler="/api/v1/query"} 22
prometheus_notifications_alertmanagers_discovered|g|The number of alertmanagers discovered and active.
  0
prometheus_notifications_queue_capacity|g|The capacity of the alert notifications queue.
  10000
prometheus_ready|g|Whether Prometheus startup was fully completed and the server is ready for normal operation.
  1
prometheus_remote_read_handler_gate_wait_duration_seconds|h|How long a remote read request spent waiting for the concurrency gate, including requests canceled while waiting.
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_remote_read_handler_queries|g|The current number of remote read queries that are either in execution or queued on the handler.
  0
prometheus_remote_storage_exemplars_in_total|c|Exemplars in to remote storage, compare to exemplars out for queue managers. Deprecated, check prometheus_wal_watcher_records_read_total and prometheus_remote_storage_exemplars_dropped_total
  0
prometheus_remote_storage_highest_timestamp_in_seconds|g|Highest timestamp that has come into the remote storage via the Appender interface, in seconds since epoch. Initialized to 0 when no data has been received yet. Deprecated, check prometheus_remote_storage_queue_highest_timestamp_seconds which is more accurate.
  0
prometheus_remote_storage_histograms_in_total|c|HistogramSamples in to remote storage, compare to histograms out for queue managers. Deprecated, check prometheus_wal_watcher_records_read_total and prometheus_remote_storage_histograms_dropped_total
  0
prometheus_remote_storage_samples_in_total|c|Samples in to remote storage, compare to samples out for queue managers. Deprecated, check prometheus_wal_watcher_records_read_total and prometheus_remote_storage_samples_dropped_total
  0
prometheus_remote_storage_string_interner_zero_reference_releases_total|c|The number of times release has been called for strings that are not interned.
  0
prometheus_rule_evaluation_duration_histogram_seconds|h|The duration for a rule to execute.
 _bucket{le="0.01"} 0
 _bucket{le="0.1"} 0
 _bucket{le="1"} 0
 _bucket{le="10"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_rule_evaluation_duration_seconds|s|The duration for a rule to execute.
 {quantile="0.5"} NaN
 {quantile="0.9"} NaN
 {quantile="0.99"} NaN
 _sum 0
 _count 0
prometheus_rule_group_duration_histogram_seconds|h|The duration of rule group evaluations.
 _bucket{le="0.01"} 0
 _bucket{le="0.1"} 0
 _bucket{le="1"} 0
 _bucket{le="10"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_rule_group_duration_seconds|s|The duration of rule group evaluations.
 {quantile="0.01"} NaN
 {quantile="0.05"} NaN
 {quantile="0.5"} NaN
 {quantile="0.9"} NaN
 {quantile="0.99"} NaN
 _sum 0
 _count 0
prometheus_sd_azure_cache_hit_total|c|Number of cache hit during refresh.
  0
prometheus_sd_azure_failures_total|c|Number of Azure service discovery refresh failures.
  0
prometheus_sd_consul_rpc_duration_seconds|s|The duration of a Consul RPC call in seconds.
 {call="service",endpoint="catalog",quantile="0.5"} NaN
 {call="service",endpoint="catalog",quantile="0.9"} NaN
 {call="service",endpoint="catalog",quantile="0.99"} NaN
 _sum{call="service",endpoint="catalog"} 0
 _count{call="service",endpoint="catalog"} 0
 {call="services",endpoint="catalog",quantile="0.5"} NaN
 {call="services",endpoint="catalog",quantile="0.9"} NaN
 {call="services",endpoint="catalog",quantile="0.99"} NaN
 _sum{call="services",endpoint="catalog"} 0
 _count{call="services",endpoint="catalog"} 0
prometheus_sd_consul_rpc_failures_total|c|The number of Consul RPC call failures.
  0
prometheus_sd_discovered_targets|g|Current number of discovered targets.
 {config="node",name="scrape"} 1
prometheus_sd_dns_lookup_failures_total|c|The number of DNS-SD lookup failures.
  0
prometheus_sd_dns_lookups_total|c|The number of DNS-SD lookups.
  0
prometheus_sd_failed_configs|g|Current number of service discovery configurations that failed to load.
 {name="notify"} 0
 {name="scrape"} 0
prometheus_sd_file_read_errors_total|c|The number of File-SD read errors.
  0
prometheus_sd_file_scan_duration_seconds|s|The duration of the File-SD scan in seconds.
 {quantile="0.5"} NaN
 {quantile="0.9"} NaN
 {quantile="0.99"} NaN
 _sum 0
 _count 0
prometheus_sd_file_watcher_errors_total|c|The number of File-SD errors caused by filesystem watch failures.
  0
prometheus_sd_http_failures_total|c|Number of HTTP service discovery refresh failures.
  0
prometheus_sd_kubernetes_events_total|c|The number of Kubernetes events handled.
 {event="add",role="endpoints"} 0
 {event="add",role="endpointslice"} 0
 {event="add",role="ingress"} 0
 {event="add",role="node"} 0
 {event="add",role="pod"} 0
 {event="add",role="service"} 0
 {event="delete",role="endpoints"} 0
 {event="delete",role="endpointslice"} 0
 {event="delete",role="ingress"} 0
 {event="delete",role="node"} 0
 {event="delete",role="pod"} 0
 {event="delete",role="service"} 0
 {event="update",role="endpoints"} 0
 {event="update",role="endpointslice"} 0
 {event="update",role="ingress"} 0
 {event="update",role="node"} 0
 {event="update",role="pod"} 0
 {event="update",role="service"} 0
prometheus_sd_kubernetes_failures_total|c|The number of failed WATCH/LIST requests.
  0
prometheus_sd_kuma_fetch_duration_seconds|s|The duration of a Kuma MADS fetch call.
 {quantile="0.5"} NaN
 {quantile="0.9"} NaN
 {quantile="0.99"} NaN
 _sum 0
 _count 0
prometheus_sd_kuma_fetch_failures_total|c|The number of Kuma MADS fetch call failures.
  0
prometheus_sd_kuma_fetch_skipped_updates_total|c|The number of Kuma MADS fetch calls that result in no updates to the targets.
  0
prometheus_sd_last_update_timestamp_seconds|g|Timestamp of the last update sent to the SD consumers.
 {config="node",name="scrape"} 1.7985518860030408e+09
prometheus_sd_linode_failures_total|c|Number of Linode service discovery refresh failures.
  0
prometheus_sd_nomad_failures_total|c|Number of nomad service discovery refresh failures.
  0
prometheus_sd_received_updates_total|c|Total number of update events received from the SD providers.
 {name="notify"} 0
 {name="scrape"} 2
prometheus_sd_updates_delayed_total|c|Total number of update events that couldn't be sent immediately.
 {name="notify"} 0
 {name="scrape"} 0
prometheus_sd_updates_total|c|Total number of update events sent to the SD consumers.
 {name="notify"} 0
 {name="scrape"} 1
prometheus_target_metadata_cache_bytes|g|The number of bytes that are currently used for storing metric metadata in the cache
 {scrape_job="node"} 0
prometheus_target_metadata_cache_entries|g|Total number of metric metadata entries in the cache
 {scrape_job="node"} 0
prometheus_target_scrape_duration_seconds|h|Total duration of the scrape from start to commit completion in seconds.
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_target_scrape_pool_exceeded_label_limits_total|c|Total number of times scrape pools hit the label limits, during sync or config reload.
  0
prometheus_target_scrape_pool_exceeded_target_limit_total|c|Total number of times scrape pools hit the target limit, during sync or config reload.
  0
prometheus_target_scrape_pool_reloads_failed_total|c|Total number of failed scrape pool reloads.
  0
prometheus_target_scrape_pool_reloads_total|c|Total number of scrape pool reloads.
  0
prometheus_target_scrape_pool_symboltable_items|g|Current number of symbols in table for this scrape pool.
 {scrape_job="node"} 0
prometheus_target_scrape_pool_sync_total|c|Total number of syncs that were executed on a scrape pool.
 {scrape_job="node"} 1
prometheus_target_scrape_pool_target_limit|g|Maximum number of targets allowed in this scrape pool.
 {scrape_job="node"} 0
prometheus_target_scrape_pool_targets|g|Current number of targets in this scrape pool.
 {scrape_job="node"} 1
prometheus_target_scrape_pools_failed_total|c|Total number of scrape pool creations that failed.
  0
prometheus_target_scrape_pools_total|c|Total number of scrape pool creation attempts.
  1
prometheus_target_scrapes_cache_flush_forced_total|c|How many times a scrape cache was flushed due to getting big while scrapes are failing.
  0
prometheus_target_scrapes_exceeded_body_size_limit_total|c|Total number of scrapes that hit the body size limit
  0
prometheus_target_scrapes_exceeded_native_histogram_bucket_limit_total|c|Total number of scrapes that hit the native histogram bucket limit and were rejected.
  0
prometheus_target_scrapes_exceeded_sample_limit_total|c|Total number of scrapes that hit the sample limit and were rejected.
  0
prometheus_target_scrapes_exemplar_out_of_order_total|c|Total number of exemplar rejected due to not being out of the expected order.
  0
prometheus_target_scrapes_sample_duplicate_timestamp_total|c|Total number of samples rejected due to duplicate timestamps but different values.
  0
prometheus_target_scrapes_sample_out_of_bounds_total|c|Total number of samples rejected due to timestamp falling outside of the time bounds.
  0
prometheus_target_scrapes_sample_out_of_order_total|c|Total number of samples rejected due to not being out of the expected order.
  0
prometheus_target_sync_failed_total|c|Total number of target sync failures.
 {scrape_job="node"} 0
prometheus_target_sync_length_histogram_seconds|h|Actual interval to sync the scrape pool.
 _bucket{scrape_job="node",le="0.01"} 1
 _bucket{scrape_job="node",le="0.1"} 1
 _bucket{scrape_job="node",le="1"} 1
 _bucket{scrape_job="node",le="10"} 1
 _bucket{scrape_job="node",le="+Inf"} 1
 _sum{scrape_job="node"} 0.00010124
 _count{scrape_job="node"} 1
prometheus_target_sync_length_seconds|s|Actual interval to sync the scrape pool.
 {scrape_job="node",quantile="0.01"} 9.8044e-05
 {scrape_job="node",quantile="0.05"} 9.8044e-05
 {scrape_job="node",quantile="0.5"} 9.8044e-05
 {scrape_job="node",quantile="0.9"} 9.8044e-05
 {scrape_job="node",quantile="0.99"} 9.8044e-05
 _sum{scrape_job="node"} 9.8044e-05
 _count{scrape_job="node"} 1
prometheus_template_text_expansion_failures_total|c|The total number of template text expansion failures.
  0
prometheus_template_text_expansions_total|c|The total number of template text expansions.
  0
prometheus_treecache_watcher_goroutines|g|The current number of watcher goroutines.
  0
prometheus_treecache_zookeeper_failures_total|c|The total number of ZooKeeper failures.
  0
prometheus_tsdb_blocks_loaded|g|Number of currently loaded data blocks
  0
prometheus_tsdb_checkpoint_creations_failed_total|c|Total number of checkpoint creations that failed.
  0
prometheus_tsdb_checkpoint_creations_total|c|Total number of checkpoint creations attempted.
  0
prometheus_tsdb_checkpoint_deletions_failed_total|c|Total number of checkpoint deletions that failed.
  0
prometheus_tsdb_checkpoint_deletions_total|c|Total number of checkpoint deletions attempted.
  0
prometheus_tsdb_clean_start|g|-1: lockfile is disabled. 0: a lockfile from a previous execution was replaced. 1: lockfile creation was clean
  1
prometheus_tsdb_compaction_chunk_range_seconds|h|Final time range of chunks on their first compaction
 _bucket{le="100"} 0
 _bucket{le="400"} 0
 _bucket{le="1600"} 0
 _bucket{le="6400"} 0
 _bucket{le="25600"} 0
 _bucket{le="102400"} 0
 _bucket{le="409600"} 0
 _bucket{le="1.6384e+06"} 0
 _bucket{le="6.5536e+06"} 0
 _bucket{le="2.62144e+07"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_compaction_chunk_samples|h|Final number of samples on their first compaction
 _bucket{le="4"} 0
 _bucket{le="6"} 0
 _bucket{le="9"} 0
 _bucket{le="13.5"} 0
 _bucket{le="20.25"} 0
 _bucket{le="30.375"} 0
 _bucket{le="45.5625"} 0
 _bucket{le="68.34375"} 0
 _bucket{le="102.515625"} 0
 _bucket{le="153.7734375"} 0
 _bucket{le="230.66015625"} 0
 _bucket{le="345.990234375"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_compaction_chunk_size_bytes|h|Final size of chunks on their first compaction
 _bucket{le="32"} 0
 _bucket{le="48"} 0
 _bucket{le="72"} 0
 _bucket{le="108"} 0
 _bucket{le="162"} 0
 _bucket{le="243"} 0
 _bucket{le="364.5"} 0
 _bucket{le="546.75"} 0
 _bucket{le="820.125"} 0
 _bucket{le="1230.1875"} 0
 _bucket{le="1845.28125"} 0
 _bucket{le="2767.921875"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_compaction_duration_seconds|h|Duration of compaction runs
 _bucket{le="1"} 0
 _bucket{le="2"} 0
 _bucket{le="4"} 0
 _bucket{le="8"} 0
 _bucket{le="16"} 0
 _bucket{le="32"} 0
 _bucket{le="64"} 0
 _bucket{le="128"} 0
 _bucket{le="256"} 0
 _bucket{le="512"} 0
 _bucket{le="1024"} 0
 _bucket{le="2048"} 0
 _bucket{le="4096"} 0
 _bucket{le="8192"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_compaction_populating_block|g|Set to 1 when a block is currently being written to the disk.
  0
prometheus_tsdb_compactions_failed_total|c|Total number of compactions that failed for the partition.
  0
prometheus_tsdb_compactions_skipped_total|c|Total number of skipped compactions due to disabled auto compaction.
  0
prometheus_tsdb_compactions_total|c|Total number of compactions that were executed for the partition.
  0
prometheus_tsdb_compactions_triggered_total|c|Total number of triggered compactions for the partition.
  0
prometheus_tsdb_data_replay_duration_seconds|g|Time taken to replay the data on disk.
  0.000281797
prometheus_tsdb_exemplar_exemplars_appended_total|c|Total number of appended exemplars.
  0
prometheus_tsdb_exemplar_exemplars_in_storage|g|Number of exemplars currently in circular storage.
  0
prometheus_tsdb_exemplar_last_exemplars_timestamp_seconds|g|The timestamp of the oldest exemplar stored in circular storage. Useful to check for what timerange the current exemplar buffer limit allows. This usually means the last timestampfor all exemplars for a typical setup. This is not true though if one of the series timestamp is in future compared to rest series.
  0
prometheus_tsdb_exemplar_max_exemplars|g|Total number of exemplars the exemplar storage can store, resizeable.
  0
prometheus_tsdb_exemplar_out_of_order_exemplars_total|c|Total number of out of order exemplar ingestion failed attempts.
  0
prometheus_tsdb_exemplar_series_with_exemplars_in_storage|g|Number of series with exemplars currently in circular storage.
  0
prometheus_tsdb_head_active_appenders|g|Number of currently active appender transactions
  0
prometheus_tsdb_head_appenders_created_total|c|Total number of appender transactions created.
  0
prometheus_tsdb_head_chunk_reads_of_removed_series_total|c|Total number of chunks that queries tried to read from the head after their series or chunks were evicted. The chunks are skipped because their samples are available from blocks.
  0
prometheus_tsdb_head_chunks|g|Total number of chunks in the head block.
  0
prometheus_tsdb_head_chunks_created_total|c|Total number of chunks created in the head
  0
prometheus_tsdb_head_chunks_removed_total|c|Total number of chunks removed in the head
  0
prometheus_tsdb_head_chunks_storage_size_bytes|g|Size of the chunks_head directory.
  0
prometheus_tsdb_head_gc_duration_seconds|s|Runtime of garbage collection in the head block.
 _sum 0
 _count 0
prometheus_tsdb_head_max_time|g|Maximum timestamp of the head block. The unit is decided by the library consumer.
  -9.223372036854776e+18
prometheus_tsdb_head_max_time_seconds|g|Maximum timestamp of the head block.
  -9.223372036854776e+15
prometheus_tsdb_head_min_time|g|Minimum time bound of the head block. The unit is decided by the library consumer.
  9.223372036854776e+18
prometheus_tsdb_head_min_time_seconds|g|Minimum time bound of the head block.
  9.223372036854776e+15
prometheus_tsdb_head_native_histogram_buckets|g|Number of positive and negative bucket entries in the most recent in-order native histogram sample of each series, including entries carried by staleness markers.
  0
prometheus_tsdb_head_native_histogram_series|g|Number of series whose most recent in-order sample is a native histogram.
  0
prometheus_tsdb_head_series|g|Total number of series in the head block.
  0
prometheus_tsdb_head_series_created_total|c|Total number of series created in the head
  0
prometheus_tsdb_head_series_not_found_total|c|Total number of requests for series that were not found.
  0
prometheus_tsdb_head_series_pending_commit_underflow_total|c|Total number of attempts to release a pending-sample reservation when none was held.
  0
prometheus_tsdb_head_series_removed_total|c|Total number of series removed in the head
  0
prometheus_tsdb_head_stale_series|g|Total number of stale series in the head block.
  0
prometheus_tsdb_head_truncations_failed_total|c|Total number of head truncations that failed.
  0
prometheus_tsdb_head_truncations_total|c|Total number of head truncations attempted.
  0
prometheus_tsdb_isolation_high_watermark|g|The highest TSDB append ID that has been given out.
  0
prometheus_tsdb_isolation_low_watermark|g|The lowest TSDB append ID that is still referenced.
  0
prometheus_tsdb_lowest_timestamp|g|Lowest timestamp value stored in the database. The unit is decided by the library consumer.
  9.223372036854776e+18
prometheus_tsdb_lowest_timestamp_seconds|g|Lowest timestamp value stored in the database.
  9.223372036854776e+15
prometheus_tsdb_mmap_chunk_corruptions_total|c|Total number of memory-mapped chunk corruptions.
  0
prometheus_tsdb_mmap_chunks_total|c|Total number of chunks that were memory-mapped.
  0
prometheus_tsdb_reloads_failures_total|c|Number of times the database failed to reloadBlocks block data from disk.
  0
prometheus_tsdb_reloads_total|c|Number of times the database reloaded block data from disk.
  1
prometheus_tsdb_retention_limit_bytes|g|Max number of bytes to be retained in the tsdb blocks, configured 0 means disabled
  0
prometheus_tsdb_retention_limit_percentage|g|Max percentage of total storage space to be retained in the tsdb blocks, configured 0 means disabled
  0
prometheus_tsdb_retention_limit_seconds|g|How long to retain samples in storage.
  1.296e+06
prometheus_tsdb_sample_ooo_delta|h|Delta in seconds by which a sample is considered out of order (reported regardless of OOO time window and whether sample is accepted or not).
 _bucket{le="600"} 0
 _bucket{le="1800"} 0
 _bucket{le="3600"} 0
 _bucket{le="7200"} 0
 _bucket{le="10800"} 0
 _bucket{le="21600"} 0
 _bucket{le="43200"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_selected_series_compaction_duration_seconds|h|Duration of compactions triggered for an explicit caller-provided list of series references.
 _bucket{le="1"} 0
 _bucket{le="2"} 0
 _bucket{le="4"} 0
 _bucket{le="8"} 0
 _bucket{le="16"} 0
 _bucket{le="32"} 0
 _bucket{le="64"} 0
 _bucket{le="128"} 0
 _bucket{le="256"} 0
 _bucket{le="512"} 0
 _bucket{le="1024"} 0
 _bucket{le="2048"} 0
 _bucket{le="4096"} 0
 _bucket{le="8192"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_selected_series_compactions_failed_total|c|Total number of compactions triggered for an explicit caller-provided list of series references that failed.
  0
prometheus_tsdb_selected_series_compactions_triggered_total|c|Total number of compactions triggered for an explicit caller-provided list of series references.
  0
prometheus_tsdb_size_retentions_total|c|The number of times that blocks were deleted because the maximum number of bytes was exceeded.
  0
prometheus_tsdb_snapshot_replay_error_total|c|Total number snapshot replays that failed.
  0
prometheus_tsdb_stale_series_compaction_duration_seconds|h|Duration of stale series compaction runs.
 _bucket{le="1"} 0
 _bucket{le="2"} 0
 _bucket{le="4"} 0
 _bucket{le="8"} 0
 _bucket{le="16"} 0
 _bucket{le="32"} 0
 _bucket{le="64"} 0
 _bucket{le="128"} 0
 _bucket{le="256"} 0
 _bucket{le="512"} 0
 _bucket{le="1024"} 0
 _bucket{le="2048"} 0
 _bucket{le="4096"} 0
 _bucket{le="8192"} 0
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_stale_series_compactions_failed_total|c|Total number of stale series compactions that failed.
  0
prometheus_tsdb_stale_series_compactions_triggered_total|c|Total number of triggered stale series compactions.
  0
prometheus_tsdb_storage_blocks_bytes|g|The number of bytes that are currently used for local storage by all blocks.
  0
prometheus_tsdb_symbol_table_size_bytes|g|Size of symbol table in memory for loaded blocks
  0
prometheus_tsdb_time_retentions_total|c|The number of times that blocks were deleted because the maximum time limit was exceeded.
  0
prometheus_tsdb_tombstone_cleanup_seconds|h|The time taken to recompact blocks to remove tombstones.
 _bucket{le="+Inf"} 0
 _sum 0
 _count 0
prometheus_tsdb_vertical_compactions_total|c|Total number of compactions done on overlapping blocks.
  0
prometheus_tsdb_wal_completed_pages_total|c|Total number of completed pages.
  0
prometheus_tsdb_wal_corruptions_total|c|Total number of WAL corruptions.
  0
prometheus_tsdb_wal_fsync_duration_seconds|s|Duration of write log fsync.
 {quantile="0.5"} NaN
 {quantile="0.9"} NaN
 {quantile="0.99"} NaN
 _sum 0
 _count 0
prometheus_tsdb_wal_page_flushes_total|c|Total number of page flushes.
  0
prometheus_tsdb_wal_record_part_writes_total|c|Total number of record parts written before flushing.
  0
prometheus_tsdb_wal_record_parts_bytes_written_total|c|Total number of record part bytes written before flushing, including CRC and compression headers.
  0
prometheus_tsdb_wal_segment_current|g|Write log segment index that TSDB is currently writing to.
  0
prometheus_tsdb_wal_storage_size_bytes|g|Size of the write log directory.
  0
prometheus_tsdb_wal_truncate_duration_seconds|s|Duration of WAL truncation.
 _sum 0
 _count 0
prometheus_tsdb_wal_truncations_failed_total|c|Total number of write log truncations that failed.
  0
prometheus_tsdb_wal_truncations_total|c|Total number of write log truncations attempted.
  0
prometheus_tsdb_wal_writes_failed_total|c|Total number of write log writes that failed.
  0
prometheus_web_federation_errors_total|c|Total number of errors that occurred while sending federation responses.
  0
prometheus_web_federation_warnings_total|c|Total number of warnings that occurred while sending federation responses.
  0
promhttp_metric_handler_requests_in_flight|g|Current number of scrapes being served.
  1
promhttp_metric_handler_requests_total|c|Total number of scrapes by HTTP status code.
 {code="200"} 0
 {code="500"} 0
 {code="503"} 0`,
  rec: {"7":{"g":[7.529,9.529,11.529,13.529],"s":"36:27535306 158600 1754900 365300;149:7163.49 200 198 200;150=8.42   ;153:86.9 0 4 1;155:11.26 0 2 0;156=16.93   ;157:7175.36 200 198 200;158=15.06   ;161:20.64 0 2 0;163:8.53 1 0 0;164:7.48 0 2 0;165:7148.09 200 198 200;166=12.73   ;169=0.23   ;171=16.36   ;172=27.52   ;173:7188.72 200 199 200;174=3.57   ;177=0.11   ;179:6.26 0 1 0;180=10.01   ;181:7143.64 200 199 200;182=9.11   ;185=0.22   ;187=15.54   ;188:35.97 0 1 0;189:7175.95 200 200 199;190=1.57   ;193=0.15   ;195=5.25   ;196:25.94 0 1 0;197:7161.29 200 198 200;198=1.93   ;201=0.1   ;203=15.41   ;204:26.34 0 2 0;205:7178.88 200 199 200;206=2.28   ;209=0.14   ;211=5.17   ;212=22.18   ;213:7152.18 199 198 199;214=5.81   ;217=0.2   ;219:15.14 0 1 0;220:31.24 0 1 0;221:7190.26 201 199 200;222=0.44   ;225=0.22   ;227=4.48   ;228=13.72   ;229:7153.85 200 198 200;230=2.05   ;233=0.13   ;235:14.27 0 1 0;236:34.73 0 1 0;237:7170.47 199 198 199;238=1.1   ;241=0.13   ;243:4.81 1 0 0;244:32.86 0 1 0;245:7163.58 200 198 199;246:8.42 0 1 0;249:7.05 0 2 0;251:12.01 0 1 0;252:18.83 0 1 0;253:7167.36 199 198 199;254=2.48   ;257=0.21   ;259:13.11 0 1 0;260:21.36 0 2 0;261:7193.76 201 198 200;262=0.78   ;265=0.05   ;267:5.41 0 1 0;268=8.98   ;269:7133.88 200 199 199;270=2.94   ;273=0.16   ;275=14.26   ;276=54.02   ;277:7169.16 200 200 200;278=1.06   ;281=0.08   ;283=5.53   ;284=33.01   ;285:7151.36 200 199 199;286=2.17   ;289=0.2   ;291=14.12   ;292:37.8 0 1 0;293:7197.52 200 199 199;294=0.71   ;297=0.05   ;299:4.32 0 1 0;300:7.02 0 1 0;301:7165.66 200 199 200;302=3.07   ;305=0.1   ;307=13.14   ;308:22.37 0 1 0;309:7182.84 200 199 199;310=0.43   ;313=0.08   ;315:4.36 0 1 0;316=21.46   ;317:7176.72 200 200 199;318=17.89   ;321=6.04   ;323=6.13   ;324=7.26   ;325:7162.61 199 200 199;326=11.14   ;329=4.04   ;331=12.04   ;332=18.6   ;333=7174.16   ;334=11.91   ;337=4.68   ;339=7.04   ;340:14.06 200 200 200;341:7143.67 200 198 200;342=9.65   ;345=3.56   ;347=15.02   ;348=35.05   ;349:7187.89 200 199 199;350=1.38   ;353=0.43   ;355:5.6 0 0 1;356:13.77 0 1 0;357:7144.36 200 196 200;358=5.98   ;361=0.16   ;363=13.49   ;364:40.61 0 3 0;365:7190.1 199 198 200;366=6.26   ;369:0.18 0 0 1;371=5.56   ;372:6.93 1 2 0;376=0.6990000000000001  0.704 ;381:2093947632 0 55598400 0;386:12232 0 8900 0;391:2737 0 4700 0;396=86.556   86.557;401:588142 0 0 200;413=0.23600000000000002   ;414=0.02   ;416=153.124  153.132 ;418=0.323   ;419=0.026000000000000002   ;421=523.171  523.176 523.179;423=170750976   ;424=6161408   ;426=3121763328   ;428=0.323   ;429=0.026000000000000002   ;431=47.884   ;433=909   ;434=106   ;436=45724   ;438=1015   ;439=152   ;441=18364   ;446=388.031   388.033;451:1132015 0 0 200;456:570801 0 0 100;461:30690705408 0 0 1228800;466:1038 0 4900 -5000;468:1002936205312 -2457600 -409600 -819200;469:1002936205312 -2457600 -409600 -819200;470:1002936205312 -2457600 -409600 -819200;477=66649365   ;478=66649365   ;479=66649365   ;480:1057928560640 -2457600 -409600 -819200;481:1057928560640 -2457600 -409600 -819200;482:1057928560640 -2457600 -409600 -819200;495:86534 0 2100 0;496:18738803 201100 1101400 323100;498:0.21 6 0 6;499:0.48 1 0 0;500:0.42 1 0 1;501=48234496   ;502=1481560064   ;503=1433325568   ;505:325513216 119193600 612761600 139673600;507:118304768 0 0 819200;508:1911918592 2457600 409600 819200;510:3226685440 25804800 26214400 419430400;514:196608 2457600 409600 819200;521:366161920 103628800 606617600 97075200;522:873480192 105267200 607027200 97075200;523:507318272 1638400 409600 0;524=10305536   ;525:522948608 104038400 0 0;526:15225626624 1638400 438272000 283443200;527:13455622144 0 437862400 283443200;531:11141120 409600 -409600 0;532=13631488   ;533=41684992   ;534:116273152 0 0 409600;537=89546752   ;538:157958144 0 0 409600;545:42250240 0 3276800 0;554:95594 1452800 1456600 1455800;555:94946 1452800 1456600 1455800;556=200   ;557=200   ;568=7   ;571:70 900 900 900;572=4   ;573:70 900 900 900;574=3   ;608=142   ;622=872   ;623:95146 1452800 1456600 1455800;638=10   ;639:70 900 900 900;642:95146 1452800 1456600 1455800;656:70 900 900 900;673=4.263037000000001 4.263126000000001 4.263461 4.263579;674=38.179680999999995  38.179692 ;675=38.518173000000004  38.518184 ;679=2   ;785=4   ;786=26   ;788=0   ;789=0   ;791=2   ;798:7 0 -200 200;1003=0   ;1004=0.9999999559783935 0.9999999581909179  ;1006=0.003504 0.000503 0.001503 0.002503;1026:50550728 57400 536800 35800;1027=7307   ;1028=3684900   ;1029:29971443 0 0 1200"},"8":{"g":[6.002,8.002,10.002,12.002,14.002],"s":"36:27618713 412000 387300 197900 163400;149:7177.43 200 199 200 200;150=8.42    ;153:87.11 1 3 1 0;155=11.3    ;156=16.95    ;157:7189.3 200 198 200 200;158=15.06    ;161=20.69    ;163:8.55 0 1 0 0;164:7.52 0 2 0 0;165:7162 200 200 200 200;166=12.73    ;169=0.23    ;171=16.38    ;172:27.57 1 0 0 0;173:7202.67 199 200 200 200;174=3.57    ;177=0.11    ;179=6.28    ;180=10.04    ;181:7157.53 200 200 200 200;182=9.11    ;185=0.22    ;187=15.59    ;188=36.02    ;189:7189.9 200 200 200 200;190=1.57    ;193=0.15    ;195=5.28    ;196=25.96    ;197:7175.2 200 200 200 200;198=1.93    ;201=0.1    ;203=15.43    ;204=26.4    ;205:7192.81 200 200 200 200;206=2.28    ;209=0.14    ;211=5.2    ;212=22.22    ;213:7166.06 200 199 201 199;214=5.81    ;217=0.2    ;219=15.17    ;220=31.3    ;221:7204.21 200 199 200 200;222=0.44    ;225=0.22    ;227=4.5    ;228=13.74    ;229:7167.76 200 199 200 199;230=2.05    ;233=0.13    ;235:14.29 0 1 0 0;236=34.79    ;237:7184.39 200 200 201 199;238=1.1    ;241=0.13    ;243=4.84    ;244=32.89    ;245:7177.5 200 200 200 199;246=8.43    ;249=7.07    ;251:12.04 0 1 0 0;252:18.87 0 1 0 0;253:7176.33 200 200 199 200;254=2.48    ;257=0.21    ;259:13.14 0 0 1 0;260:26.35 1 0 0 0;261=7207.69    ;262=0.78    ;265=0.05    ;267=5.42    ;268:9.03 200 200 201 200;269:7147.79 199 199 199 200;270=2.94    ;273=0.16    ;275:14.3 0 0 1 0;276=54.08    ;277:7183.15 200 200 201 199;278=1.06    ;281=0.08    ;283=5.53    ;284=33.01    ;285:7165.28 200 199 200 200;286=2.17    ;289=0.2    ;291:14.15 0 1 0 0;292=37.85    ;293:7211.46 200 200 200 200;294=0.71    ;297=0.05    ;299=4.33    ;300=7.06    ;301:7179.58 200 199 200 200;302=3.08    ;305=0.1    ;307=13.17    ;308=22.4    ;309:7196.75 200 200 200 200;310=0.43    ;313=0.08    ;315=4.4    ;316=21.49    ;317:7190.62 200 200 200 200;318=17.89    ;321=6.05    ;323:6.15 0 0 1 0;324=7.31    ;325:7176.54 200 200 200 199;326=11.15    ;329=4.05    ;331=12.07    ;332=18.62    ;333:7180.52 199 200 200 200;334=11.92    ;337=4.69    ;339=7.05    ;340=21.69    ;341:7157.56 199 199 199 200;342=9.65    ;345=3.56    ;347=15.08    ;348:35.09 1 1 1 0;349:7201.8 200 200 200 200;350=1.39    ;353=0.43    ;355=5.63    ;356=13.82    ;357:7158.25 200 200 200 199;358=5.99    ;361=0.16    ;363=13.54    ;364=40.68    ;365:7203.98 200 200 200 200;366=6.26    ;369=0.19    ;371=5.6    ;372=7    ;376=0.704  0.71  ;381:2094503616 0 51243200 0 0;386:12321 0 7700 0 0;391:2784 0 3500 0 0;396=86.584 86.58500000000001  86.586 ;401:588238 200 0 200 0;413=0.23600000000000002    ;414=0.02    ;416=153.168  153.172  ;418=0.323    ;419=0.026000000000000002    ;421=523.2760000000001 523.278 523.283 523.285 ;423=170750976    ;424=6161408    ;426=3121763328    ;428=0.323    ;429=0.026000000000000002    ;431=47.884    ;433=909    ;434=106    ;436=45724    ;438=1015    ;439=152    ;441=18364    ;446=388.10200000000003 388.104   ;451:1132355 200 0 200 0;456:571041 1000 0 100 0;461:30693318656 4915200 0 1228800 0;466:1088 -5000 -100 0 0;468:1002936201216 -2457600 -409600 -819200 -409600;469:1002936201216 -2457600 -409600 -819200 -409600;470:1002936201216 -2457600 -409600 -819200 -409600;477=66649365    ;478=66649365    ;479=66649365    ;480:1057928556544 -2457600 -409600 -819200 -409600;481:1057928556544 -2457600 -409600 -819200 -409600;482:1057928556544 -2457600 -409600 -819200 -409600;495:86772 100 2000 100 0;496:18794582 348900 367900 230500 201700;498:0.46 5 0 0 4;499=0.5    ;500:0.47 1 0 0 1;501=48222208    ;502=1481863168    ;503=1433640960    ;505:325300224 83558400 -55705600 38912000 21708800;507:118464512 819200 0 819200 0;508:1911922688 2457600 409600 819200 409600;510:3221909504 85196800 0 819200 0;514:188416 3276800 409600 819200 409600;521:365920256 70860800 -44236800 31948800 24985600;522:873107456 72499200 -43827200 32358400 24985600;523:507187200 1638400 409600 409600 0;524=10338304    ;525:523366400 58572800 0 19660800 0;526:15193120768 229376000 -44646400 409600 0;527:13422927872 227737600 -45465600 0 0;531:11132928 0 409600 0 0;532=13631488    ;533:41697280 0 409600 0 0;534:116310016 409600 1228800 0 0;537=89546752    ;538:158007296 409600 1638400 0 0;545:42299392 -1638400 4915200 -1638400 0;554:95923 1453400 1455600 1455000 1456600;555:95275 1453400 1455600 1455000 1456600;556=200    ;557=200    ;568=7    ;571:75 900 900 900 900;572=4    ;573:75 900 900 900 900;574=3    ;608=144    ;622=872    ;623:95475 1453400 1455600 1455000 1456600;638=10    ;639:75 900 900 900 900;642:95475 1453400 1455600 1455000 1456600;656:75 900 900 900 900;673=4.270599 4.274634 4.274697 4.2747470000000005 4.274826;674=38.181502 38.181503 38.181608999999995  ;675=38.520032 38.520033000000005 38.520139  ;679=2    ;785=4    ;786=26    ;788=0    ;789=0    ;791=2    ;798:7 0 0 0 -100;1003=0    ;1004=0.9999999523315429  0.999999954711914  ;1006=0.002504 0.003504 0.000504 0.001504 0.002504;1026:50623880 124700 338600 14000 1500;1027=7307    ;1028=3684900    ;1029:29973995 4800 0 1200 0"},"9":{"g":[6.481,8.481,10.481,12.481,14.481],"s":"36:27695849 138800 1888700 368600 357500;149:7193.3 200 197 200 199;150=8.42    ;153:87.35 0 7 2 2;155:11.32 0 1 1 0;156:17.01 0 1 0 0;157:7205.25 200 198 199 200;158=15.06    ;161:20.75 0 1 0 7;163:8.57 0 0 0 1;164:7.56 0 0 0 1;165:7177.93 201 197 199 200;166=12.73    ;169=0.23    ;171:16.39 0 1 0 0;172:27.6 0 1 0 0;173:7218.61 200 199 200 200;174=3.57    ;177=0.11    ;179:6.3 0 1 0 0;180:10.06 0 0 1 0;181:7173.44 200 198 200 199;182=9.11    ;185=0.22    ;187:15.6 0 1 0 0;188:36.04 0 1 0 0;189:7205.86 200 197 200 200;190=1.57    ;193=0.15    ;195:5.3 0 1 0 0;196:25.96 0 1 0 0;197:7191.06 199 197 200 200;198=1.94    ;201=0.1    ;203:15.48 1 0 0 0;204:26.46 1 0 0 0;205:7208.77 200 198 200 199;206=2.28    ;209=0.14    ;211:5.23 0 0 0 1;212:22.24 0 1 0 0;213:7181.96 201 197 200 200;214=5.81    ;217=0.2    ;219:15.2 0 1 0 0;220=31.34    ;221:7220.14 200 198 200 199;222:0.44 0 1 0 0;225=0.22    ;227=4.52    ;228=13.76    ;229:7183.63 200 198 200 200;230=2.05    ;233=0.13    ;235=14.34    ;236:34.86 0 1 0 0;237:7200.34 200 198 200 200;238=1.1    ;241=0.13    ;243:4.86 0 1 0 0;244=32.93    ;245:7193.43 200 197 200 199;246=8.43    ;249=7.07    ;251:12.08 0 1 0 1;252:18.91 0 1 0 0;253:7192.25 200 199 199 200;254=2.48    ;257=0.21    ;259=13.18    ;260:26.39 0 2 0 0;261:7214.52 200 199 199 200;262=0.78    ;265=0.05    ;267=5.42    ;268:18.2 0 1 0 0;269:7163.68 201 198 199 200;270=2.94    ;273=0.16    ;275:14.34 0 0 1 0;276:54.12 0 1 0 0;277:7199.13 201 200 199 200;278=1.06    ;281=0.08    ;283=5.54    ;284=33.02    ;285:7181.2 200 195 200 200;286=2.17    ;289=0.2    ;291=14.19    ;292:37.87 0 3 0 1;293:7227.44 200 200 199 200;294=0.71    ;297=0.05    ;299=4.35    ;300=7.07    ;301:7195.5 199 198 199 197;302=3.08    ;305=0.1    ;307:13.19 0 1 0 0;308:22.45 0 2 0 3;309:7212.67 200 198 199 200;310=0.43    ;313=0.08    ;315=4.42    ;316:21.55 0 2 0 0;317:7206.59 200 199 199 200;318=17.89    ;321=6.05    ;323:6.16 0 1 0 0;324:7.32 0 1 0 0;325:7192.44 200 198 200 199;326=11.16    ;329=4.05    ;331:12.1 0 0 0 1;332:18.66 0 1 0 0;333:7196.49 200 200 199 200;334=11.92    ;337=4.69    ;339:7.06 0 1 0 0;340=21.69    ;341:7173.44 201 197 200 199;342=9.65    ;345=3.56    ;347:15.13 0 1 0 0;348=35.16    ;349:7217.76 200 198 200 199;350=1.39    ;353=0.43    ;355=5.65    ;356:13.83 0 1 0 0;357=7169.4    ;358=5.99    ;361=0.16    ;363=13.58    ;364:45.5 200 200 199 201;365:7219.27 199 199 199 200;366=6.26    ;369=0.19    ;371:5.62 0 0 1 0;372:7.69 0 1 0 1;376=0.71  0.716  ;381:2095016048 0 27858400 0 0;386:12398 0 6500 0 0;391:2819 0 3200 0 0;396=86.61    ;401:588336 0 0 0 200;413=0.23600000000000002    ;414=0.02    ;416=153.204  153.212  ;418=0.323    ;419=0.026000000000000002    ;421=523.393  523.399  523.4010000000001;423=170750976    ;424=6161408    ;426=3121763328    ;428=0.323    ;429=0.026000000000000002    ;431=47.884    ;433=909    ;434=106    ;436=45724    ;438=1015    ;439=152    ;441=18364    ;446=388.188    388.189;451:1132712 0 0 0 200;456:571308 0 0 0 100;461:30696116224 0 0 0 1228800;466:1038 0 4800 -5000 100;468:1002936205312 -2457600 -409600 -819200 -409600;469:1002936205312 -2457600 -409600 -819200 -409600;470:1002936205312 -2457600 -409600 -819200 -409600;477=66649365    ;478=66649365    ;479=66649365    ;480:1057928560640 -2457600 -409600 -819200 -409600;481:1057928560640 -2457600 -409600 -819200 -409600;482:1057928560640 -2457600 -409600 -819200 -409600;495:87038 0 2000 0 1900;496:18849017 181400 1189400 322200 353300;498:0.58 4 0 3 0;499=0.51    ;500:0.49 1 0 1 0;501:48242688 409600 0 0 0;502:1482182656 409600 0 819200 1228800;503:1433939968 0 0 819200 1228800;505:328298496 129433600 -40550400 174489600 -1638400;507:118640640 0 0 0 819200;508:1911918592 2457600 409600 819200 409600;510:3231617024 32768000 27033600 0 26214400;514:200704 2457600 409600 819200 409600;521:368754688 126156800 -36044800 158105600 21708800;522:875810816 127795200 -34816000 158105600 20480000;523:507056128 1638400 1228800 0 -1228800;524=10354688    ;525:523825152 77824000 13107200 0 6553600;526:15178420224 1638400 335872000 819200 -46284800;527:13408043008 0 334643200 0 -46284800;531:11145216 0 -409600 409600 819200;532=13631488    ;533=41725952    ;534:116506624 819200 -1228800 819200 819200;537=89546752    ;538:158232576 819200 -1228800 819200 819200;545:42184704 0 4915200 0 3276800;554:95657 1453300 1456800 1453100 1455600;555:95009 1453300 1456800 1453100 1455600;556=200    ;557=200    ;568=7    ;571:71 900 900 900 900;572=4    ;573:71 900 900 900 900;574=3    ;608=146    ;622=872    ;623:95209 1453300 1456800 1453100 1455600;638=10    ;639:71 900 900 900 900;642:95209 1453300 1456800 1453100 1455600;656:71 900 900 900 900;673=4.280341999999999 4.280464 4.280855 4.280970999999999 4.281117;674=38.182332  38.182359  ;675=38.520877  38.520904  ;679=2    ;785=4    ;786=26    ;788=0    ;789=0    ;791=2    ;1003=0    ;1004=0.9999999559020996  0.9999999562835693  ;1006=0.002503 0.003503 0.000504 0.001504 0.002504;1026:50700066 47600 536600 32400 332400;1027=7307    ;1028=3684900    ;1029:29976727 0 0 0 1200"},"10":{"g":[6.961,8.961,10.961,12.961,14.961],"s":"36:27785300 325500 249200 180400 1775500;149:7209.19 199 200 200 198;150=8.42    ;153:87.52 6 0 1 4;155:11.36 0 0 0 2;156:17.06 0 0 0 1;157:7221.16 200 200 200 197;158=15.06    ;161:20.92 0 0 0 2;163:8.59 0 0 0 1;164:7.6 0 0 0 3;165:7193.83 199 200 199 198;166=12.73    ;169=0.23    ;171:16.42 0 0 0 1;172:27.65 0 1 0 0;173:7234.56 200 200 200 200;174=3.57    ;177=0.11    ;179=6.33    ;180=10.08    ;181:7189.3 200 199 200 198;182=9.12    ;185=0.22    ;187:15.65 0 0 0 1;188:36.11 0 0 0 2;189:7221.8 200 200 200 200;190=1.57    ;193=0.15    ;195=5.32    ;196=25.98    ;197:7206.94 200 199 200 198;198=1.94    ;201=0.1    ;203=15.52    ;204=26.49    ;205:7224.7 200 200 200 199;206=2.28    ;209=0.14    ;211=5.24    ;212=22.27    ;213:7197.86 200 200 200 198;214=5.82    ;217=0.2    ;219=15.24    ;220:31.38 0 0 0 2;221:7236.09 199 200 200 200;222=0.45    ;225=0.22    ;227=4.54    ;228:13.77 0 0 0 1;229:7199.53 151 0 0 0;230=2.05    ;233=0.13    ;235=14.38    ;236:34.92 49 200 200 199;237:7210.37 49 200 200 199;238=1.1    ;241=0.13    ;243:4.87 0 0 0 1;244:38.87 151 0 0 0;245:7209.33 200 199 200 198;246=8.43    ;249=7.08    ;251=12.12    ;252:18.95 0 0 0 1;253:7208.15 199 200 200 198;254=2.48    ;257=0.21    ;259:13.21 1 0 0 0;260:26.44 1 0 0 3;261:7230.48 200 200 200 200;262=0.78    ;265=0.05    ;267:5.43 0 0 0 1;268=18.21    ;269:7179.6 197 200 200 197;270=2.94    ;273=0.16    ;275:14.36 0 1 0 1;276:54.17 3 0 0 0;277:7215.13 200 200 200 200;278=1.06    ;281=0.08    ;283:5.54 0 0 0 1;284:33.02 0 0 0 1;285:7197.06 200 200 200 198;286=2.17    ;289=0.2    ;291=14.22    ;292=37.95    ;293:7243.4 200 200 200 199;294=0.71    ;297=0.05    ;299=4.36    ;300:7.08 0 0 0 1;301:7211.33 200 200 200 198;302=3.08    ;305=0.1    ;307:13.25 0 0 0 1;308:22.56 0 0 0 2;309:7228.61 200 200 200 199;310=0.44    ;313=0.08    ;315=4.43    ;316=21.58    ;317:7222.53 200 200 200 197;318=17.9    ;321:6.09 0 0 0 1;323=6.17    ;324:7.35 0 0 1 1;325:7208.31 200 199 199 197;326=11.17    ;329=4.07    ;331:12.14 0 0 0 1;332:18.72 0 1 1 1;333:7212.44 200 200 200 198;334=11.93    ;337:4.69 0 0 0 1;339=7.08    ;340:21.7 0 0 0 2;341:7189.34 200 199 200 198;342=9.65    ;345=3.56    ;347=15.16    ;348:35.21 0 0 0 1;349:7233.72 200 200 200 198;350=1.39    ;353=0.43    ;355:5.66 1 0 0 1;356:13.84 0 0 0 2;357:7176.64 199 200 200 197;358=5.99    ;361=0.16    ;363:13.61 0 0 1 0;364:54.21 1 0 0 2;365:7235.22 200 200 200 200;366=6.26    ;369=0.19    ;371=5.64    ;372=7.72    ;376=0.716  0.721  ;381:2095294632 0 33567200 0 0;386:12463 0 8000 0 0;391:2851 0 4900 0 0;396=86.639    86.64;401:588434 0 0 0 200;413=0.23600000000000002  0.24  ;414=0.02    ;416=153.268  153.276  ;418=0.323  0.326  ;419=0.026000000000000002    ;421=523.505  523.51  523.523;423:170750976 0 14745600 0 0;424=6161408    ;426=3121763328    ;428=0.323  0.326  ;429=0.026000000000000002    ;431=47.884    ;433:909 0 600 0 0;434=106    ;436=45724    ;438:1015 0 3000 0 0;439=152    ;441=18364    ;446=388.266    388.278;451:1133064 0 0 0 2400;456:571562 0 0 0 1600;461:30698831872 0 0 0 16384000;466:1038 -100 0 0 5100;468:1002936205312 -2457600 -409600 -819200 -409600;469:1002936205312 -2457600 -409600 -819200 -409600;470:1002936205312 -2457600 -409600 -819200 -409600;477=66649365    ;478=66649365    ;479=66649365    ;480:1057928560640 -2457600 -409600 -819200 -409600;481:1057928560640 -2457600 -409600 -819200 -409600;482:1057928560640 -2457600 -409600 -819200 -409600;495:87276 1900 100 0 2000;496:18909554 319600 266600 209500 1105200;498:0.63 0 0 3 0;499:0.51 0 0 1 0;500:0.51 0 0 1 0;501=48209920    ;502:1482534912 409600 14745600 0 4915200;503:1434324992 409600 14745600 0 4915200;505:329113600 167526400 19251200 31948800 -514457600;507:118808576 0 14745600 0 819200;508:1911918592 2457600 409600 819200 409600;510:3218042880 52428800 0 0 0;514:196608 2457600 409600 819200 -14745600;521:369647616 189235200 13107200 58163200 -531660800;522:876490752 190464000 13107200 58163200 -531660800;523:506843136 1228800 0 0 0;524=10338304    ;525:522686464 88064000 0 0 0;526:15258443776 -329728000 14745600 -22937600 262963200;527:13487943680 -331366400 0 -22937600 258048000;531:11124736 819200 0 0 -409600;532=13631488    ;533=41627648    ;534:116416512 0 1228800 -2457600 0;537=89546752    ;538:158044160 0 1228800 -2457600 0;545:42250240 4915200 -1638400 0 0;554:95902 1453500 1453900 1455800 1455400;555:95254 1453500 1453900 1455800 1455400;556=200    ;557=200    ;568=7    ;571:74 900 900 900 900;572=4    ;573:74 900 900 900 900;574=3    ;608=148    ;622=872    ;623:95454 1453500 1453900 1455800 1455400;638=10    ;639:74 900 900 900 900;642:95454 1453500 1453900 1455800 1455400;656:74 900 900 900 900;673=4.288379 4.288894 4.289096 4.289251 4.2896719999999995;674=38.183506  38.183527000000005  ;675=38.522071000000004  38.522091999999994  ;679:2 0 0 0 100;785=4    ;786=26    ;788=0    ;789=0    ;791=2    ;798:6 0 0 100 -100;1003=0    ;1004=0.9999998025207519 0.9999999549713134 0.9999999458007812  ;1006=0.002505 0.003505 0.000504 0.001504 0.002504;1026:50774984 372800 13000 11900 459200;1027=7307    ;1028:3684900 0 14400 0 0;1029:29979379 0 0 0 16000"},"11":{"g":[7.413,9.413,11.413,13.413],"s":"36:27860259 1591000 384400 349200;149=7218.73   ;150=8.42   ;153=87.72   ;155=11.4   ;156:23.47 200 200 200;157:7237.1 200 200 200;158=15.06   ;161:20.96 0 1 0;163=8.61   ;164=7.64   ;165:7209.71 198 200 198;166=12.73   ;169=0.23   ;171=16.46   ;172:27.72 0 0 2;173:7250.54 199 199 200;174=3.57   ;177=0.11   ;179=6.35   ;180:10.1 1 0 0;181:7205.21 194 199 200;182=9.12   ;185=0.22   ;187:15.67 2 0 0;188:36.17 5 1 0;189:7237.77 198 200 200;190=1.57   ;193=0.15   ;195=5.34   ;196:25.98 3 0 0;197:7222.83 198 199 200;198=1.94   ;201=0.1   ;203:15.57 1 0 0;204:26.49 1 0 0;205:7240.65 200 200 200;206=2.29   ;209=0.14   ;211=5.27   ;212=22.28   ;213:7213.78 199 200 200;214=5.82   ;217=0.2   ;219:15.26 2 0 0;220=31.42   ;221:7252.06 198 200 200;222=0.45   ;225=0.22   ;227:4.55 0 0 1;228:13.78 1 0 0;229:7208.78 199 200 200;230=2.05   ;233=0.13   ;235=14.4   ;236:41.65 1 0 0;237:7224.82 199 199 200;238=1.1   ;241=0.13   ;243=4.89   ;244:40.39 1 0 0;245:7225.18 199 199 200;246=8.43   ;249=7.08   ;251:12.16 1 0 0;252:19.02 2 0 0;253:7224.04 197 200 199;254=2.49   ;257=0.21   ;259:13.24 0 0 1;260:26.52 1 0 0;261:7246.46 199 200 200;262=0.78   ;265=0.05   ;267=5.45   ;268:18.22 1 0 0;269:7195.44 198 199 200;270=2.94   ;273=0.16   ;275:14.43 1 0 0;276:54.23 2 0 1;277:7231.09 200 200 200;278=1.06   ;281=0.08   ;283=5.56   ;284=33.06   ;285:7212.97 199 200 200;286=2.17   ;289=0.2   ;291:14.25 1 0 0;292=37.98   ;293:7259.38 200 200 200;294=0.71   ;297=0.05   ;299=4.37   ;300=7.09   ;301:7227.27 198 200 200;302=3.08   ;305=0.1   ;307:13.28 1 0 1;308:22.59 1 0 0;309:7244.56 199 199 200;310=0.44   ;313=0.08   ;315:4.44 1 0 0;316:21.61 3 0 0;317:7238.5 200 199 201;318=17.9   ;321=6.11   ;323=6.18   ;324=7.37   ;325:7224.2 198 199 200;326=11.17   ;329=4.07   ;331=12.18   ;332=18.76   ;333:7228.37 200 200 200;334=11.94   ;337=4.7   ;339=7.1   ;340=21.74   ;341:7205.25 198 200 199;342=9.65   ;345=3.57   ;347:15.18 1 0 1;348:35.26 2 0 0;349:7249.67 198 199 200;350=1.39   ;353=0.43   ;355:5.71 1 0 0;356:13.88 2 0 0;357:7192.55 198 199 200;358=5.99   ;361=0.16   ;363:13.64 2 0 0;364:54.27 1 0 1;365:7251.21 199 200 200;366=6.26   ;369=0.19   ;371=5.66   ;372=7.72   ;376=0.721  0.724 ;381:2095630304 0 23596000 0;386:12543 0 5300 0;391:2900 0 3000 0;396=86.664   ;401=588532   ;413=0.24   ;414=0.02   ;416=153.296  153.3 ;418=0.326   ;419=0.026000000000000002   ;421=523.615  523.618 ;423=170898432   ;424=6161408   ;426=3121763328   ;428=0.326   ;429=0.026000000000000002   ;431=47.884   ;433=915   ;434=106   ;436=45724   ;438=1045   ;439=152   ;441=18364   ;446=388.345   ;451=1133424   ;456=571820   ;461=30701576192   ;466:1038 5000 -5000 -100;468:1002936205312 -2457600 -409600 -819200;469:1002936205312 -2457600 -409600 -819200;470:1002936205312 -2457600 -409600 -819200;477=66649365   ;478=66649365   ;479=66649365   ;480:1057928560640 -2457600 -409600 -819200;481:1057928560640 -2457600 -409600 -819200;482:1057928560640 -2457600 -409600 -819200;495:87535 1900 100 1900;496:18962611 1007600 350400 339400;498:0.64 0 3 0;499=0.52   ;500:0.52 0 1 0;501=48214016   ;502:1482887168 -819200 0 0;503:1434673152 -819200 0 0;505:325054464 178995200 92979200 63897600;507=119123968   ;508:1911918592 2457600 409600 819200;510:3223097344 426803200 0 26214400;514:196608 2457600 409600 819200;521:365936640 138854400 83968000 61849600;522:872775680 141312000 83968000 63078400;523:506839040 2457600 0 1228800;524=10305536   ;525:523968512 77824000 13107200 0;526:15263219712 -516096000 0 -256819200;527:13492371456 -516096000 0 -258048000;531:11165696 409600 0 0;532=13631488   ;533:41635840 -3276800 0 0;534:116371456 0 -409600 2867200;537=89546752   ;538:158007296 -3276800 -409600 2867200;545:42348544 -3276800 0 -4915200;554:95914 1452700 1454200 1454600;555:95266 1452700 1454200 1454600;556=200   ;557=200   ;568=7   ;571:75 900 900 900;572=4   ;573:75 900 900 900;574=3   ;608=150   ;622=872   ;623:95466 1452700 1454200 1454600;638=10   ;639:75 900 900 900;642:95466 1452700 1454200 1454600;656:75 900 900 900;673=4.296759 4.297085 4.297175 4.297285;674=38.185271  38.185278 ;675=38.523881  38.523888 ;679=2   ;785=4   ;786=26   ;788=0   ;789=0   ;791=2   ;798:7 -200 0 100;1003=0   ;1004=0.999999947189331  0.9999999461212158 ;1006=0.002504 0.003504 0.000504 0.001504;1026:50850099 514900 33600 333700;1027=7307   ;1028=3685044   ;1029=29982059   "},"12":{"g":[5.887,7.887,9.887,11.887,13.887,15.887],"s":"36:27951370 666800 523400 485300 1843700 703300;149:7224.92 199 199 199 198 200;150=8.42     ;153:87.84 6 2 1 6 0;155:11.43 0 1 0 0 1;156:31.25 1 1 0 1 0;157:7251.09 200 200 200 200 200;158=15.06     ;161=21     ;163=8.61     ;164=7.64     ;165:7223.48 199 196 192 195 199;166:12.73 0 1 0 0 0;169:0.23 0 0 0 1 0;171:16.57 1 1 5 2 0;172:27.81 0 2 3 3 1;173:7264.48 199 200 200 198 200;174=3.57     ;177=0.11     ;179:6.37 0 0 0 1 0;180:10.14 0 0 0 1 0;181:7218.99 198 197 197 196 198;182=9.12     ;185=0.22     ;187:15.74 1 3 2 1 0;188:36.3 0 2 0 2 1;189:7251.72 200 200 199 200 200;190=1.57     ;193=0.15     ;195=5.37     ;196=26.02     ;197:7236.65 198 196 198 196 198;198=1.94     ;201=0.1     ;203:15.64 1 1 2 2 2;204:26.58 1 2 0 2 1;205:7254.63 200 200 200 198 200;206=2.29     ;209=0.14     ;211=5.27     ;212:22.29 0 0 0 1 0;213:7227.7 200 199 200 198 199;214=5.83     ;217=0.2     ;219:15.31 0 0 0 1 0;220:31.48 0 0 0 2 1;221:7265.98 200 199 200 199 199;222=0.45     ;225=0.22     ;227:4.59 0 0 1 0 0;228:13.82 0 1 0 0 0;229:7222.68 198 200 198 198 200;230=2.05     ;233=0.13     ;235:14.44 2 0 0 1 0;236:41.7 0 0 0 2 0;237:7238.73 200 197 198 199 200;238=1.11     ;241=0.13     ;243:4.92 0 1 1 0 0;244:40.44 0 1 0 1 0;245:7239.03 200 200 199 198 200;246=8.43     ;249=7.08     ;251:12.23 1 0 0 0 0;252:19.08 0 0 0 2 0;253:7237.94 200 199 200 199 200;254=2.49     ;257=0.21     ;259=13.27     ;260:26.56 0 0 0 2 0;261:7260.39 200 199 199 198 199;262=0.78     ;265=0.05     ;267:5.5 0 0 0 0 1;268:18.26 0 0 0 1 0;269:7209.33 198 199 199 198 198;270=2.94     ;273=0.16     ;275:14.45 1 0 0 1 1;276:54.31 1 1 1 1 1;277:7245.05 200 200 200 199 200;278=1.06     ;281=0.08     ;283=5.57     ;284=33.07     ;285:7226.87 197 199 199 197 200;286=2.17     ;289=0.2     ;291:14.28 1 1 0 2 0;292:38.02 3 0 0 2 0;293:7273.36 200 200 200 200 198;294=0.71     ;297=0.05     ;299:4.38 0 0 0 0 1;300:7.09 0 0 0 0 1;301:7241.19 200 199 199 197 200;302=3.08     ;305=0.1     ;307:13.31 0 0 0 1 0;308:22.63 0 1 0 3 0;309:7258.43 200 199 200 197 200;310=0.44     ;313=0.09     ;315:4.49 1 0 0 1 0;316:21.72 1 0 0 3 0;317:7252.48 200 200 200 199 200;318=17.9     ;321=6.12     ;323:6.19 0 0 0 1 0;324=7.37     ;325:7238.06 199 199 200 197 198;326=11.17     ;329=4.07     ;331:12.22 0 0 0 1 2;332:18.82 0 1 0 1 0;333:7242.35 200 200 199 200 200;334=11.95     ;337=4.71     ;339=7.1     ;340=21.74     ;341:7219.09 193 198 199 196 197;342=9.65     ;345=3.57     ;347:15.24 3 0 1 1 1;348:35.36 2 1 1 3 2;349:7263.6 200 200 200 199 195;350=1.39     ;353:0.43 0 0 0 0 1;355:5.74 0 0 0 1 2;356:13.92 0 0 0 1 2;357:7206.41 199 198 198 196 198;358=5.99     ;361=0.16     ;363:13.72 0 1 2 2 1;364:54.32 0 1 1 2 1;365:7265.2 200 200 200 199 200;366=6.26     ;369=0.19     ;371=5.66     ;372=7.72     ;376=0.724  0.729   ;381:2095866264 0 32594400 0 0 0;386:12596 0 7700 0 0 0;391:2930 0 4700 0 0 0;396=86.69   86.69200000000001  ;401:588630 0 0 200 0 0;413=0.24     ;414=0.02     ;416=153.328  153.332   ;418=0.326     ;419=0.026000000000000002     ;421=523.718  523.723 523.727  523.738;423=170898432     ;424=6161408     ;426=3121763328     ;428=0.326     ;429=0.026000000000000002     ;431=47.884     ;433=915     ;434=106     ;436=45724     ;438=1045     ;439=152     ;441=18364     ;446=388.419   388.421  388.432;451:1133773 0 0 200 0 2200;456:572076 0 0 100 0 1600;461:30704254976 0 0 1228800 0 15564800;466:1036 200 0 0 5100 -5300;468:1002936201216 -4096000 -819200 -1228800 -819200 -1228800;469:1002936201216 -4096000 -819200 -1228800 -819200 -1228800;470:1002936201216 -4096000 -819200 -1228800 -819200 -1228800;477=66649365     ;478=66649365     ;479=66649365     ;480:1057928556544 -4096000 -819200 -1228800 -819200 -1228800;481:1057928556544 -4096000 -819200 -1228800 -819200 -1228800;482:1057928556544 -4096000 -819200 -1228800 -819200 -1228800;495:87950 9400 7300 7400 9100 7500;496:19026055 625300 538400 477600 1244300 640700;498:0.95 0 0 1 0 -8;499=0.54     ;500:0.59 0 0 1 0 -1;501:48214016 1228800 -819200 1228800 2048000 -409600;502:1483173888 3686400 -819200 9420800 2048000 -409600;503:1434959872 2457600 0 8192000 0 0;505:329195520 203571200 63897600 110592000 321945600 143360000;507:119291904 0 0 819200 0 0;508:1911922688 4096000 819200 1228800 819200 1228800;510:3226243072 58982400 419430400 52428800 0 27852800;514:208896 4096000 819200 1228800 819200 -14745600;521:370073600 234700800 29900800 130252800 267878400 142131200;522:876793856 237158400 30720000 123289600 268697600 143360000;523:506720256 2457600 819200 -6963200 819200 1228800;524:10301440 819200 -4915200 1228800 2457600 -819200;525:524386304 70860800 13107200 26214400 -409600 0;526:15239372800 -253132800 -460390400 -1207910400 -83968000 -732364800;527:13468364800 -258048000 -461209600 -1209139200 -84787200 -733593600;531:11067392 26214400 -13107200 -15564800 11468800 14336000;532=13631488     ;533=41623552     ;534:116457472 -819200 819200 -409600 -819200 -2048000;537=89546752     ;538:158081024 -819200 819200 -409600 -819200 -2048000;545:42332160 1638400 -3276800 1638400 -4915200 6553600;554:188665 7592200 7492000 7618800 7495400 7620500;555:188017 7592200 7492000 7618800 7495400 7620500;556=200     ;557=200     ;568:96 3800 3600 3700 3600 3700;569:2 200 0 0 0 0;571:965 39200 37800 38800 37800 38800;572=4     ;573:965 39200 37800 38800 37800 38800;574:92 3800 3600 3700 3600 3700;608=152     ;622=872     ;623:188217 7592200 7492000 7618800 7495400 7620500;638=10     ;639:965 39200 37800 38800 37800 38800;642:188217 7592200 7492000 7618800 7495400 7620500;656:965 39200 37800 38800 37800 38800;673=4.301286 4.3020510000000005 4.303041 4.304125 4.305509 4.306309000000001;674=38.187106  38.189574   ;675=38.525746  38.528243   ;785:4 200 0 0 0 0;786:26 200 0 0 0 0;788=0     ;789=0     ;791:91 3700 3600 3700 3600 3700;798:5 300 0 -100 0 100;1003=0     ;1004=0.9999999645233154   0.9999999862823487  ;1006=0.001504 0.002504 0.003504 0.000503 0.001503 0.002503;1026:50996008 3240200 2819500 2905300 3293900 2973300;1027=7307     ;1028=3685044     ;1029:29984675 0 0 1200 0 15200","p":[5.967,7.967,9.967,11.967,13.967,15.967],"ps":"258:91 3600 3700 3600 3700 3600;249:91 3600 3700 3600 3700 3600;250:91 3600 3700 3600 3700 3600;251:91 3600 3700 3600 3700 3600;252:91 3600 3700 3600 3700 3600;257:91 3600 3700 3600 3700 3600;255:91 3600 3700 3600 3700 3600;253:91 3600 3700 3600 3700 3600;256:91 3600 3700 3600 3700 3600;254:91 3600 3700 3600 3700 3600;260:91 3600 3700 3600 3700 3600;259=0.010631028000000006 0.015524077 0.020726128999999996 0.025399894999999995 0.030328828 0.035321193;264=1     ;284:91 3600 3700 3600 3700 3600;317:0 100 100 100 100 100"},"13":{"g":[6.385,8.385,10.385,12.385,14.385],"s":"36:28055778 373800 529200 206500 144600;149:7242.77 199 199 200 200;150=8.42    ;153:88.14 1 2 0 0;155:11.49 1 0 0 0;156=31.34    ;157:7269.08 200 200 200 200;158=15.06    ;161:21.04 0 2 0 0;163=8.61    ;164:7.64 0 0 1 0;165:7241.19 200 199 200 200;166=12.74    ;169=0.24    ;171=16.68    ;172=27.96    ;173:7282.41 200 200 200 200;174=3.57    ;177=0.11    ;179=6.39    ;180=10.17    ;181:7236.77 199 199 200 200;182=9.12    ;185=0.22    ;187=15.85    ;188=36.4    ;189:7269.68 200 200 200 200;190=1.57    ;193=0.15    ;195=5.37    ;196=26.04    ;197:7254.41 199 200 200 200;198=1.94    ;201=0.1    ;203:15.75 0 1 0 0;204=26.7    ;205:7272.58 200 199 200 201;206=2.29    ;209=0.14    ;211:5.28 0 1 0 0;212=22.31    ;213:7245.61 200 199 200 200;214=5.83    ;217=0.2    ;219=15.32    ;220=31.54    ;221:7283.91 200 200 200 200;222=0.45    ;225=0.22    ;227=4.63    ;228=13.85    ;229:7240.56 198 199 200 199;230=2.05    ;233=0.13    ;235=14.48    ;236:41.73 1 0 0 0;237:7256.65 200 200 199 201;238=1.11    ;241=0.13    ;243:4.94 0 1 0 0;244=40.47    ;245:7256.93 200 200 200 200;246=8.43    ;249=7.11    ;251:12.27 0 1 0 0;252=19.13    ;253:7255.85 200 199 199 200;254=2.49    ;257=0.21    ;259:13.29 0 1 0 0;260=26.58    ;261:7278.28 199 200 200 200;262=0.79    ;265=0.05    ;267=5.52    ;268=18.31    ;269:7227.18 200 199 200 200;270=2.94    ;273=0.16    ;275:14.5 0 0 0 1;276:54.4 1 0 0 0;277:7263 200 200 200 200;278=1.06    ;281=0.08    ;283=5.6    ;284=33.09    ;285:7244.74 199 200 199 200;286=2.17    ;289=0.2    ;291:14.35 1 0 0 0;292:38.1 0 1 0 0;293:7291.32 200 200 199 201;294=0.71    ;297=0.05    ;299=4.4    ;300=7.1    ;301:7259.05 199 200 200 200;302=3.08    ;305=0.1    ;307:13.35 0 1 0 0;308=22.7    ;309:7276.36 199 200 200 200;310=0.44    ;313=0.09    ;315=4.53    ;316=21.78    ;317:7270.44 200 200 200 200;318=17.9    ;321:6.12 1 0 0 0;323=6.22    ;324=7.38    ;325:7255.89 199 200 199 201;326=11.17    ;329=4.07    ;331:12.3 1 0 0 0;332:18.91 0 0 1 0;333:7260.29 200 200 200 200;334=11.97    ;337=4.72    ;339:7.11 0 1 0 0;340:21.76 0 0 1 0;341:7236.8 199 199 200 199;342=9.65    ;345=3.57    ;347:15.36 0 1 1 0;348:35.49 1 0 1 0;349=7276.14    ;350=1.39    ;353=0.44    ;355=5.79    ;356:19.32 199 200 200 201;357:7224.2 200 199 200 201;358=5.99    ;361=0.16    ;363=13.81    ;364=54.42    ;365:7283.19 199 198 199 201;366=6.26    ;369=0.19    ;371=5.67    ;372:7.72 1 2 0 0;376=0.729  0.735  ;381:2096192208 0 52175200 0 0;386:12673 0 8000 0 0;391:2977 0 4900 0 0;396=86.717 86.718   ;401:588726 200 0 0 0;413=0.24    ;414=0.02    ;416=153.364  153.372  ;418=0.326    ;419=0.026000000000000002    ;421=523.832 523.8340000000001 523.84  ;423=170898432    ;424=6161408    ;426=3121763328    ;428=0.326    ;429=0.026000000000000002    ;431=47.884    ;433=915    ;434=106    ;436=45724    ;438=1045    ;439=152    ;441=18364    ;446=388.50100000000003 388.502   ;451:1134137 200 0 0 0;456:572333 1000 0 0 0;461:30707310592 4915200 0 0 0;466:1086 -800 -4000 -100 0;468:1002936201216 -2457600 -409600 -819200 -409600;469:1002936201216 -2457600 -409600 -819200 -409600;470:1002936201216 -2457600 -409600 -819200 -409600;477=66649365    ;478=66649365    ;479=66649365    ;480:1057928556544 -2457600 -409600 -819200 -409600;481:1057928556544 -2457600 -409600 -819200 -409600;482:1057928556544 -2457600 -409600 -819200 -409600;495:88641 0 2200 0 0;496:19102349 335900 449100 230300 189000;498:0.89 1 0 0 1;499:0.54 1 0 0 0;500:0.6 0 0 0 1;501=48222208    ;502=1483468800    ;503=1435246592    ;505:330854400 173670400 29081600 -32768000 -17203200;507:119459840 819200 0 0 0;508:1911922688 2457600 409600 819200 409600;510:3226767360 0 53248000 0 0;514:188416 3276800 409600 819200 409600;521:371347456 157286400 72499200 -46284800 -13516800;522:877957120 158924800 73318400 -46284800 -13516800;523:506609664 1638400 819200 0 0;524:10305536 0 3276800 0 0;525:523726848 77824000 32768000 12288000 -409600;526:15247618048 -64307200 -102400000 581632000 0;527:13476421632 -65945600 -103219200 581632000 0;531:11169792 0 1638400 -1638400 0;532=13631488    ;533=41648128    ;534:116396032 819200 -819200 0 409600;537=89546752    ;538:158044160 819200 -819200 0 409600;545:42151936 0 3276800 0 0;554:95841 1454200 1453100 1454600 1455700;555:95193 1454200 1453100 1454600 1455700;556=200    ;557=200    ;568=7    ;571:74 900 900 900 900;572=4    ;573:74 900 900 900 900;574=3    ;608=154    ;622=872    ;623:95393 1454200 1453100 1454600 1455700;638=10    ;639:74 900 900 900 900;642:95393 1454200 1453100 1454600 1455700;656:74 900 900 900 900;673=4.3131580000000005 4.313955 4.3140860000000005 4.314292 4.314419;674=38.190824  38.190847999999995  ;675=38.529514000000006  38.529538  ;679=2    ;785=4    ;786=26    ;788=0    ;789=0    ;791=2    ;798:7 -200 0 0 200;1003=0    ;1004=0.9999999558258057  1.0000000213775635  ;1006=0.002504 0.003504 0.000504 0.001504 0.002504;1026:51237073 47300 351400 4600 3400;1027=7307    ;1028=3685044    ;1029:29987659 4800 0 0 0"},"18":{"g":[6.501,8.501,10.501,12.501,14.501,16.501,18.501,20.501],"s":"36:28402736 384900 401400 215300 296700 1833300 358900 330000;149:7303.32 200 199 199 200 197 200 197;150=8.43       ;153:88.86 4 4 4 5 11 5 1;155:11.65 0 1 0 0 0 0 2;156:31.5 0 0 0 0 1 0 1;157:7329.76 200 200 200 200 198 200 200;158=15.07       ;161:21.27 0 1 0 0 5 0 1;163:8.71 0 0 0 0 1 0 0;164=7.75       ;165:7301.65 200 197 200 200 198 200 199;166=12.74       ;169=0.24       ;171:16.82 0 1 0 0 1 0 0;172:28.24 0 2 0 0 0 0 0;173:7343.19 200 200 199 201 198 200 200;174=3.58       ;177=0.11       ;179:6.43 0 0 0 0 1 0 0;180:10.26 0 0 0 0 1 0 0;181:7297.32 200 199 200 201 195 199 200;182=9.13       ;185=0.22       ;187:15.98 0 0 0 0 1 0 0;188:36.58 0 0 0 0 3 1 1;189:7330.45 200 200 200 200 198 200 200;190=1.58       ;193=0.16       ;195:5.43 1 0 0 0 1 0 0;196:26.12 0 0 0 0 0 0 1;197:7314.98 200 199 199 200 198 199 200;198=1.95       ;201=0.1       ;203:15.88 1 0 0 0 0 1 0;204:26.85 0 1 0 0 1 0 0;205:7333.32 200 200 200 200 200 199 200;206=2.29       ;209=0.14       ;211=5.37       ;212=22.42       ;213:7306.01 200 199 200 200 199 200 199;214=5.83       ;217=0.2       ;219:15.51 1 0 0 0 0 0 0;220:31.85 0 0 0 0 2 0 0;221:7344.68 200 200 200 200 199 200 200;222=0.45       ;225=0.22       ;227=4.68       ;228:13.94 1 0 0 0 0 0 0;229:7300.99 199 200 200 198 198 199 200;230=2.06       ;233=0.13       ;235:14.62 0 0 0 1 1 0 0;236:41.99 0 1 0 1 0 1 0;237:7317.42 200 200 199 201 198 200 200;238=1.11       ;241=0.13       ;243:4.99 0 0 0 0 1 0 0;244:40.54 0 0 0 0 0 0 1;245:7317.42 200 199 200 200 199 200 199;246=8.44       ;249=7.16       ;251=12.37       ;252:19.38 0 0 0 0 1 0 0;253:7316.4 199 199 200 199 198 199 199;254=2.5       ;257=0.21       ;259:13.4 0 1 0 0 2 1 0;260:26.75 1 0 0 0 1 0 0;261:7339.03 200 200 200 200 199 200 200;262=0.79       ;265=0.05       ;267=5.6       ;268=18.39       ;269:7287.74 200 200 199 200 198 200 199;270=2.95       ;273=0.16       ;275:14.61 0 1 0 0 0 0 1;276:54.6 0 0 0 0 1 0 0;277:7323.65 200 200 200 200 199 200 200;278=1.07       ;281=0.08       ;283=5.7       ;284:33.26 0 0 0 0 1 0 0;285:7305.3 200 199 200 200 199 199 200;286=2.18       ;289=0.2       ;291=14.48       ;292:38.32 0 0 1 0 0 1 0;293:7352.02 200 200 199 200 200 200 200;294=0.72       ;297=0.05       ;299=4.48       ;300=7.24       ;301:7319.58 80 0 0 0 0 0 0;302=3.08       ;305=0.1       ;307=13.48       ;308:22.89 119 200 200 200 200 200 200;309:7331.69 120 200 200 200 200 199 200;310=0.45       ;313=0.09       ;315=4.57       ;316:27.3 80 0 0 0 0 0 0;317:7331.23 200 200 200 200 199 200 200;318=17.9       ;321=6.24       ;323=6.26       ;324:7.44 0 0 0 0 1 0 1;325:7316.4 200 200 199 200 199 200 200;326=11.2       ;329=4.08       ;331:12.44 0 0 0 0 1 0 0;332=19.14       ;333:7320.96 200 199 200 200 199 200 199;334:12 0 0 0 1 0 0 0;337=4.76       ;339:7.19 0 1 0 0 1 0 1;340:21.92 0 0 0 1 0 0 0;341:7297.31 200 199 200 200 200 199 200;342=9.66       ;345=3.57       ;347=15.5       ;348:35.69 0 0 0 0 1 0 0;349:7328.07 200 200 199 201 198 200 200;350=1.39       ;353=0.44       ;355:5.84 0 0 1 0 0 0 0;356:28.2 0 0 1 0 1 0 0;357:7284.73 199 199 199 198 198 200 200;358=6       ;361=0.16       ;363:13.92 0 0 0 1 0 0 0;364:54.66 0 2 0 1 1 0 0;365:7343.85 200 200 200 200 198 200 200;366=6.27       ;369=0.22       ;371=5.74       ;372:7.85 0 0 0 0 1 0 0;376=0.749  0.755     ;381:2098037640 0 40550400 0 0 0 0 0;386:12979 0 10300 0 0 0 0 0;391:3162 0 7500 0 0 0 0 0;396=86.843 86.84400000000001   86.845  86.846 ;401:589204 200 0 0 200 0 200 0;413=0.24       ;414=0.02       ;416=153.592  153.6     ;418=0.326       ;419=0.026000000000000002       ;421=524.337 524.339 524.345  524.347 524.3580000000001 524.361 ;423=170898432       ;424=6161408       ;426=3121763328       ;428=0.326       ;429=0.026000000000000002       ;431=47.884       ;433=915       ;434=106       ;436=45724       ;438=1045       ;439=152       ;441=18364       ;446=388.86 388.861   388.863 388.873 388.875 ;451:1135861 200 0 0 200 2000 200 0;456:573596 1000 0 0 500 1300 300 0;461:30721024000 4915200 0 0 2867200 13516800 2048000 0;466:1088 -5200 100 -100 0 5100 -5000 -100;468:1002936201216 -2457600 -409600 -819200 -819200 -819200 -409600 -819200;469:1002936201216 -2457600 -409600 -819200 -819200 -819200 -409600 -819200;470:1002936201216 -2457600 -409600 -819200 -819200 -819200 -409600 -819200;477:66649365 0 0 0 -100 0 0 0;478:66649365 0 0 0 -100 0 0 0;479:66649365 0 0 0 -100 0 0 0;480:1057928556544 -2457600 -409600 -819200 -819200 -819200 -409600 -819200;481:1057928556544 -2457600 -409600 -819200 -819200 -819200 -409600 -819200;482:1057928556544 -2457600 -409600 -819200 -819200 -819200 -409600 -819200;495:89668 0 2000 0 1900 1900 0 2000;496:19327841 337800 383300 230200 298200 1131500 318300 323600;498:0.6 3 0 3 0 0 3 0;499=0.54       ;500:0.56 1 0 1 0 0 0 0;501:48193536 0 0 0 0 409600 0 0;502:1485004800 0 409600 0 409600 409600 0 819200;503:1436811264 0 409600 0 409600 0 0 819200;505:328613888 228556800 27443200 22118400 5734400 -643072000 49152000 14336000;507:120274944 819200 0 0 819200 0 819200 0;508:1911922688 2457600 409600 819200 819200 819200 409600 819200;510:3222163456 85196800 0 0 0 0 0 0;514:184320 3276800 409600 819200 819200 -13926400 1638400 819200;521:368861184 216678400 57753600 -7782400 72089600 -683622400 47513600 42598400;522:874721280 218726400 58982400 -7782400 74137600 -682803200 47513600 43827200;523:505860096 2048000 1228800 0 2048000 819200 0 1228800;524:10289152 0 0 0 0 0 0 -3276800;525:522956800 97075200 13107200 6553600 13107200 52428800 0 0;526:15209820160 27852800 230195200 19660800 -565248000 557465600 0 -203161600;527:13437849600 25804800 228556800 19660800 -567705600 556646400 0 -205209600;531:11149312 1638400 819200 -409600 -409600 -819200 0 819200;532=13631488       ;533=41566208       ;534:116580352 0 1228800 -409600 -1638400 409600 2867200 -3686400;537=89546752       ;538:158146560 0 1228800 -409600 -1638400 409600 2867200 -3686400;545:42201088 0 -4915200 0 3276800 -1638400 0 0;554:95855 1464500 1468700 1468400 1556500 1467000 1470900 1467700;555:95207 1464500 1468700 1468400 1556500 1467000 1470900 1467700;556:200 10000 10000 10000 10000 10000 10000 10000;557:200 10000 10000 10000 10000 10000 10000 10000;568:7 200 200 200 300 200 200 200;571:74 1300 1300 1300 2300 1300 1300 1300;572:4 200 200 200 200 200 200 200;573:74 1300 1300 1300 2300 1300 1300 1300;574:3 0 0 0 100 0 0 0;608=164       ;622=872       ;623:95407 1474500 1478700 1478400 1566500 1477000 1480900 1477700;638=10       ;639:74 1300 1300 1300 2300 1300 1300 1300;642:95407 1474500 1478700 1478400 1566500 1477000 1480900 1477700;656:74 1300 1300 1300 2300 1300 1300 1300;673=4.338095999999999 4.338989 4.339076 4.339212000000001 4.339352 4.33958 4.3403410000000004 4.340466;674=38.202898  38.202940000000005  38.202945   ;675=38.541813000000005  38.541855000000005  38.54186   ;679:2 100 -100 0 0 0 0 0;785=4       ;786=26       ;788=0       ;789=0       ;791:2 0 0 0 100 0 0 0;798:5 200 -200 200 -200 0 0 0;1003=0       ;1004=0.999999973815918    0.999999951675415   ;1006=0.001004 0.002004 0.003004 0.004004 0.001003 0.002003 0.003003 0.004003;1026:51532102 77700 343700 29900 773100 511900 13300 330600;1027=7307       ;1028=3685044       ;1029:30001051 4800 0 0 2800 13200 2000 0"}}
};
