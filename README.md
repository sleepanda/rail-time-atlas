# 动车时圈 · Rail Time Atlas

## [在线体验 · Live Demo](https://rail-time-atlas-cn.gleamingmole3.chatgpt.site/)

[中文](#中文) · [English](#english)

<a id="中文"></a>
## 中文

动车时圈是一张交互式地图。选择出发城市或车站、乘车日期和时间上限，就能查看到各站最快的直达动车班次。拖动 0–12 小时的时间轴，或点击播放，观察可达范围如何变化。点击地图上的车站或列表中的结果可查看车次、上下车站和到发时间。

### 本地运行

项目使用纯 HTML、CSS 和 JavaScript，时刻表已包含在仓库中。在仓库根目录运行以下命令，启动静态文件服务。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

浏览器打开 [http://127.0.0.1:8000](http://127.0.0.1:8000)。部署到静态托管时，将 `dist/` 设为发布目录，入口是 `index.html`。

### 时刻表与计算口径

- 随仓库附带的是 **2026 年 11 月 21 日**发布的全国铁路 GTFS 快照，包含 **9,541 个 G、D、C 车次**和 **1,757 个车站**。快照记录的开行日期为 2026 年 11 月 6 日至 2027 年 2 月 8 日，各日覆盖不同。
- 最短直达时间从上车站发车算到目的站到达，含沿途停站时间，不含候车、市内交通或换乘。选定日期时，以上车站发车的北京时间日期为准。「不限日期」会在快照收录的班次中取最短用时。
- 选择城市会搜索已归入该城市的车站。地图用经停站之间的连线示意行程。个别坐标由上游数据估算。
- 网页使用固定时刻表快照。实际开行和票务信息请查询[铁路 12306](https://www.12306.cn/)。

### 更新时刻表

1. 从 [中国铁路 GTFS 发布页](https://github.com/wensimehrp/chinese-railway-gtfs/releases) 下载所需版本的 `output_gtfs.zip`。
2. 在仓库根目录使用 Python 3.11 或更新版本运行导入脚本。将文件路径和标签替换为刚下载的版本。

   ```sh
   python3 scripts/import_gtfs.py /path/to/output_gtfs.zip --release gtfs-20261121-092339
   ```

3. 导入会重新生成 `dist/data.js` 并输出车次、车站和快照信息。重新加载网页，核对数据来源和几个已知班次后再发布。

导入脚本针对该上游的数据格式编写。它保留 G、D、C 字头列车，合并名称与坐标均相同的站码，并校正可以识别的跨午夜到达日期偏移。

### 数据署名

- 列车时刻和车站坐标来自 [wensimehrp 的中国铁路 GTFS](https://github.com/wensimehrp/chinese-railway-gtfs/releases/tag/gtfs-20261121-092339)，数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。上游资料说明其时刻数据通过 RailGo-Parser 获取，车站坐标来自 OpenStreetMap。
- 底图采用 [Natural Earth 的 1:110m 陆地轮廓](https://www.naturalearthdata.com/downloads/110m-physical-vectors/)，已裁切并简化。

<a id="english"></a>
## English

Rail Time Atlas shows how far you can travel by direct train from a city or station in China. Choose a departure point, service date, and time limit. Drag the 0–12 hour slider or play the animation to see the reachable stations change. Select a station on the map or in the results to see the train number, boarding station, destination, and scheduled times.

### Run locally

The app uses plain HTML, CSS, and JavaScript. The timetable is bundled with the repository. Run the following command from the repository root to start a static file server.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser. On a static host, publish the `dist/` directory with `index.html` as the entry point.

### Timetable and routing

- The bundled Chinese Railway GTFS snapshot was published on **November 21, 2026**. It contains **9,541 G, D, and C train services** and **1,757 stations**. Recorded service dates span November 6, 2026 through February 8, 2027, with coverage varying by day.
- The fastest direct journey is measured from scheduled departure at the boarding station to scheduled arrival. It includes intermediate stops and excludes time spent waiting, reaching the station, or transferring. The selected date is the boarding station's departure date in China Standard Time (UTC+8). The all-dates option searches the entire snapshot.
- A city search uses its configured station group. Map lines connect scheduled stops schematically. Some coordinates are estimated by the upstream data project.
- The app uses a fixed timetable snapshot. Check [China Railway 12306](https://www.12306.cn/) for actual operations and ticket availability.

### Refresh the timetable

1. Download `output_gtfs.zip` from the desired [Chinese Railway GTFS release](https://github.com/wensimehrp/chinese-railway-gtfs/releases).
2. Run the importer from the repository root using Python 3.11 or newer. Use the file path and release tag for your downloaded archive.

   ```sh
   python3 scripts/import_gtfs.py /path/to/output_gtfs.zip --release gtfs-20261121-092339
   ```

3. The importer regenerates `dist/data.js` and prints the snapshot version, trip count, and station count. Reload the app and check the data source and a few known journeys before publishing.

The importer targets this upstream feed's format. It keeps trains with G, D, and C prefixes, merges station codes with identical names and coordinates, and corrects identifiable date offsets at stops that cross midnight.

### Attribution

- Schedules and station coordinates come from [wensimehrp’s Chinese Railway GTFS](https://github.com/wensimehrp/chinese-railway-gtfs/releases/tag/gtfs-20261121-092339), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The upstream project credits RailGo-Parser for schedules and OpenStreetMap for station coordinates.
- The basemap uses [Natural Earth’s 1:110m land outlines](https://www.naturalearthdata.com/downloads/110m-physical-vectors/), clipped and simplified.
