# 区域经济指标服务 · 前端

`area-econ-metrics` 的配套前端。后端是一个从零实现的指标数据服务（49 万行事实数据、4 个统计接口、Excel 异步导入导出、行级数据权限），
这个前端的目的不是"再做一个后台"，而是**把后端那些只能靠 curl 证明的能力，变成能点开看的证据**。

```
Vue 3.5 · TypeScript 5.6 · Vite 5 · Element Plus 2.9 · ECharts 5.6 · Pinia · Vue Router
9 个页面 · 38 个后端接口 · 深色科技风
```

---

## 一、长什么样

### 概览大屏

4 个 KPI、区域柱状图、前 15 名累计占比、同比两端。每块面板右上角是**本次请求的实测耗时**，不是写死的文案。

![概览大屏](docs/screenshots/dashboard.png)

### 权限对比（这个项目最硬的一页）

同一接口、同样参数、五种身份并排跑。数字必须不一样 —— 如果五种身份返回相同的行数，
那"行级数据权限"就只是 README 里的一个词。

![权限对比](docs/screenshots/security.png)

### 其余页面

| 页面 | 截图 | 看什么 |
|---|---|---|
| 趋势分析 | ![趋势](docs/screenshots/trend.png) | 折线 + 逐周期表（环比由前端算），纵轴不从 0 开始 |
| 区域排行 | ![排行](docs/screenshots/rank.png) | TOP N 滑块、名次徽章、占比条 |
| 同比环比 | ![同比](docs/screenshots/yoy.png) | 基期/当期、红涨绿跌、`null` 显示 `--` |
| 明细数据 | ![明细](docs/screenshots/fact.png) | 页脚 `total` 随身份变：489,600 → 35,904 |
| 数据导入 | ![导入](docs/screenshots/import.png) | 拖拽上传 → 任务轮询 → 错误分类 → 重试 |
| 数据导出 | ![导出](docs/screenshots/export.png) | **提交任务 → 轮询进度 → 下载**，48 万行不占着浏览器等 |
| 基础数据 | ![基础](docs/screenshots/base.png) | 区域 CRUD + 指标字典两个 Tab |

---

## 二、为什么要做这个前端

后端的 README 里有 11 行性能数字和一张"反向验证"表，但它们全是文字。
没有前端的时候，想验证"行级数据权限真的生效了"，只能打开终端敲：

```bash
curl -H "X-User-Id: 1" .../api/stat/category-summary | jq '.data | length'   # 150
curl -H "X-User-Id: 2" .../api/stat/category-summary | jq '.data | length'   # 11
```

前端把这件事变成了一个开关。**这是它存在的唯一理由**，其余页面都是为这个开关服务的：

| 想证明的事 | 在哪个页面看 | 怎么算证成了 |
|---|---|---|
| 行级数据权限真的写进了 SQL | 权限对比 | 同一接口、同样参数，五种身份返回 150 / 11 / 1 / 11 / 0 |
| 分页插件的顺序是对的 | 明细数据 | total 随身份变化：489,600 → 35,904，而不是恒定 489,600 |
| 趋势接口确实快 | 趋势分析 | 每块面板右上角是**本次请求实测耗时**，不是写死的文案 |
| 缓存确实在干活 | 顶栏 | 点一下看命中率，再去趋势页反复切分类，命中率会涨 |
| 导入是真异步 | 数据导入 | 接单 20~60 ms 返回 taskId，任务卡片自己轮询到 5 秒后完成 |
| 导出也是真异步 | 数据导出 | 接单 11 ms，48.96 万行在后台生成 16.18 秒，进度条按已导行数涨 |

---

## 三、快速开始

### 1. 先起后端

前端**不带任何 mock**，所有数字都来自真实接口。后端不起来，页面会正常打开但全是空态。

```bash
cd ../area-econ-metrics
mvn -DskipTests package
java -jar target/area-econ-metrics-1.0.0.jar --server.port=18080
```

需要本机有 MySQL 8（库 `area_econ`，48.96 万行事实数据）和 Redis 5。
数据库没准备好就按后端 README 的"快速开始"跑那 5 个 SQL。

> 异步导出用到 `export_task` 表，建表语句在 `sql/07-导出任务表.sql`。没建也能启动（启动清理会打一条 warn），
> 但提交导出任务会失败 —— 所以这一步别漏。

### 2. 再起前端

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173
```

### 3. 改后端地址

`.env.development`：

```ini
VITE_API_TARGET=http://127.0.0.1:18080
```

> ⚠️ 后端 `application.yml` 里写的是 8080，README 让你跑 18080 —— 这两个不一致是这个项目自带的坑，
> 所以地址做成变量，换端口不用改代码。

---

## 四、页面与接口对照

| 页面 | 路由 | 主要接口 | 关键点 |
|---|---|---|---|
| 概览大屏 | `/dashboard` | `category-summary` `top-regions` `yoy` | 4 个 KPI + 区域柱状 + 累计占比 + 同比两端 |
| 趋势分析 | `/trend` | `trend` | 折线 + 逐周期表（环比由前端算） |
| 区域排行 | `/rank` | `top-regions` | TOP N 滑块、名次徽章、占比条 |
| 同比环比 | `/yoy` | `yoy` | 基期/当期、红涨绿跌、`null` 显示 `--` |
| 明细数据 | `/fact` | `fact/page` | **total 对比全表 489,600** |
| 数据导入 | `/import` | `import/async` `task/{id}` `error-summary` `errors` `retry` `template` | 轮询退避 0.8→5s |
| 数据导出 | `/export` | `export/task/fact` `export/task/stat` `export/task/dict` `export/task/{id}` `…/download` `…/cancel` `…/recent` | **提交 → 轮询 → 下载**，文件保留 30 分钟 |
| 基础数据 | `/base` | `region/*` `indicator/*` | 区域 CRUD + 指标字典 |
| 权限对比 | `/security` | `auth/users` `auth/data-scope` `auth/data-scope-stats` | **五身份并排对比 + 权限标注清单** |

---

## 五、异步导出：提交 → 轮询 → 下载

这是这一版最大的改动。之前导出是"点一下，浏览器挂着等文件"，48 万行要 16 秒，
网关 30~60 秒掐连接是常态，一旦掐断用户拿到的是一个**打不开的 xlsx**，还会反复重试。

### 状态机

```
POST /api/export/task/fact
  ├─ 建记录 PENDING（11 ms）
  ├─ 扔进线程池
  └─ 返回 taskId                     ← 用户此刻就能去别的页面

线程池里：
  ├─ 恢复身份上下文（★ 见下面第一个坑）
  ├─ RUNNING
  ├─ 写临时文件，每 2000 行回调一次进度 → 节流写库
  └─ SUCCESS + 文件名/大小/行数

GET  /api/export/task/{id}           轮询，看到 SUCCESS 就停
GET  /api/export/task/{id}/download  校验归属后回传文件
（30 分钟后定时任务把文件和记录一起删掉）
```

实测数据（`admin` 全量 vs `changsha` 市辖区）：

| 身份 | 接单耗时 | 生成耗时 | 行数 | 文件大小 |
|---|---|---|---|---|
| admin（ALL） | 11 ms | 16.18 s | 489,600 | 21.10 MB |
| changsha（REGION 4301） | 5 ms | 1.50 s | 35,904 | 1.62 MB |
| viewer（无辖区） | 5 ms | — | 0 | 失败：没有符合条件的数据 |
| 区域汇总（统计） | 6 ms | 616 ms | 150 | 7.6 KB |
| 区域维表 | 3 ms | 90 ms | 150 | 7.4 KB |

### 关键改动：把"往哪里写"抽出来

原来三个导出方法都长这样：

```java
exportFact(query, HttpServletResponse response)
    → 校验 → setExcelHeaders(response, 文件名) → response.getOutputStream() → 写 xlsx
```

"生成 Excel"和"往 TCP 连接上吐字节"绑死了，异步根本做不了 —— 后台线程里没有 request/response。
所以要抽一层 `ExportFileSink`：

| 实现 | 用在哪 | 特点 |
|---|---|---|
| `HttpResponseSink` | 同步导出（`GET /api/export/*`） | 边生成边推给浏览器，不落盘 |
| `FileSink` | 异步导出（`POST /api/export/task/*`） | 先写临时文件，成功后再提供下载 |

改动后**同一份导出逻辑只有一份**（`ExportServiceImpl`），同步接口的行为和响应头一个字都没变。

### 三个必须写清楚的坑

**① ThreadLocal 跨线程会丢 —— 而且丢得很隐蔽**

数据权限靠 `DataScopeContext`（ThreadLocal）传递当前用户。导出跑在线程池上，那个线程没有请求，ThreadLocal 是 `null`，
于是 `DataScopeInnerInterceptor` 抛 403，任务在后台悄悄失败。用户的感受是"导出失败了"，日志里是"没有用户上下文"——
一个完全不指向根因的报错。

解法是提交时 `capture()`、线程里 `restore()`、`finally` 里 `clear()`。三行代码，漏任何一行都有后果：
漏 restore → 403 或匿名身份；漏 clear → 线程被复用，下一个任务顶着上一个人的身份导出。

**② 两个限流器会打架**

同步导出有个信号量（`stat.export.max-concurrent: 2`），异步线程池又是个池子。
池子如果开 4 而信号量只有 2，后两个任务会一路跑到 Service 里被信号量拒掉 —— 用户看到的是
"排队排到我了，却告诉我当前导出人数较多"。所以池子的 core/max 定成 2，和信号量对齐，注释也写在配置类里了。

**③ 取消和"正在写"之间的竞态**

用户点取消时，那个线程还在往文件里写字节，它不知道库里的状态被改了。
所以取消做了两件事：库里置 `FAILED`，同时给一个"每批都能看到"的标记（进度回调里检查）。
任务完成时用**条件更新**（`WHERE status='RUNNING'`）写 SUCCESS —— 否则会出现"点了取消，几秒后状态又变回 SUCCESS、文件还躺在磁盘上"。

实测：第 6 号任务在 24%（118,000 行）被取消，状态停在 `FAILED / 任务已取消`，半截文件当场删除。

### 其它几个细节

- **下载时能带 `Content-Length`**：文件已完整落盘，浏览器显示的是真实百分比。流式导出做不到（生成完才知道多大）。
- **越权下载会被拒**：导出文件里是**数据**。如果不校验归属，一个 taskId 就绕过了整套行级权限。
  实测 `X-User-Id: 2` 去下载 admin 的 1 号任务，返回"无权访问该任务：它由其他账号发起"。
  例外只有 `data_scope=ALL` 的管理员。
- **进度写库要节流**：48 万行按 2000 行/批是 245 次回调，每次都 UPDATE 等于把数据库当日志表用。
  阈值取"涨 3 个百分点 或 过 400ms"，实测一个 30 秒的任务只写 20 多次。
- **启动清理僵尸任务**：进程重启后线程池是空的，库里那些 `PENDING/RUNNING` 永远不会有人执行，
  前端会一直看到"生成中 37%"停在那里。所以启动时把它们标成 `FAILED / 服务重启导致任务中断`。
- **文件保留 30 分钟**：定时任务每 5 分钟清一次（文件 + 记录）。过期后点下载会明确说
  "文件已过期（保留 30 分钟），请重新导出"，而不是 404。

---

## 六、目录结构

```
src/
├── api/
│   ├── http.ts        axios 实例：注入 X-User-Id、解包 Result、blob 下载、401 兜底
│   ├── stat.ts        四个统计接口 + 缓存命中率
│   ├── files.ts       明细分页、导入、同步导出、**异步导出任务（提交/轮询/取消/下载）**
│   ├── meta.ts        区域 / 指标字典 + 区域 CRUD
│   ├── auth.ts        我是谁 / 花名册 / 权限报告
│   └── types.ts       后端返回对象的类型（手写，字段注明了 null 的可能）
├── components/
│   ├── BaseChart.vue  ECharts 封装：resize、loading、空态、清画布
│   ├── StatCard.vue   KPI 卡（右上角挂本次耗时）
│   └── PageHead.vue   页头
├── layouts/AppLayout.vue   侧边栏 + 顶栏（身份切换 / 健康灯 / 缓存）
├── stores/user.ts     身份状态（localStorage 持久化 + version 触发重取）
├── utils/
│   ├── format.ts      千分位、百分比、字节、毫秒、涨跌配色
│   ├── period.ts      周期编码生成（2024 / 2024Q1 / 2024-01）
│   └── chart.ts       深色图表公共样式
├── views/             9 个页面
docs/screenshots/      9 张截图（README 里引用的就是这些）
```

---

## 七、几个必须知道的约定

### 1. 身份 = 一个请求头

后端没有登录，`UserContextInterceptor` 从 `X-User-Id` 解析身份，缺失就 401。
所以前端所谓"切换用户"只是改 `localStorage` 里的一个数字，然后整页重取数。

**首次访问时 `localStorage` 是空的** —— 这一版第一跑就栽在这里：所有请求没带头，
页面能打开但每个数字都是 0。现在 `http.ts` 兜底到 1（admin），`store` 启动时把默认值落盘。

### 2. 返回体是 `{ code, message, data }`

业务异常也是 HTTP 200 + `code=500`。如果不在拦截器里判 `code`，
组件会拿到 `undefined` 然后在渲染层崩掉，真正的错误信息反而丢了。

### 3. 数值字段是 BigDecimal

`share` 是**已经乘过 100 的百分数**（后端 SQL 里 `ROUND(... * 100, 2)`，返回 `1.03` 表示 1.03%）。
第一版按 0~1 的比率又乘了一次，页面上直接出现 `103.00%`。
现在 `fmtShare()` 只补 `%` 号，注释也写清了量纲。

### 4. 分页 total 是两个不同的数

`/api/fact/page` 的 `total` 是"权限过滤之后的 COUNT"。
admin 489,600、changsha 35,904、yuelu 3,264、viewer 0 —— **这个差异是正确性的证据，不要"修"它**。
如果哪天四种身份 total 一样了，说明分页插件跑到权限拦截器前面去了：数据还对，只有总数错。

### 5. 空数组是正常结果

`viewer`（辖区为空）调统计接口会返回 `[]`，不是错误。
所有图表都有独立空态，文案明确写"当前身份下没有可见数据" —— 而不是让用户对着空白坐标系猜。

### 6. 轮询要退避，而且要用 setTimeout 递归

导入和导出都在轮询，两处都写成"0.6s 起，每次 ×1.3，封顶 3s（导入 5s）"。
用 `setInterval(1000)` 有两个问题：请求数固定不下来（20 秒 = 20 次，大半只是把 61 变成 62），
而且上一轮没回来就发下一轮，弱网时能把自己打死。`setTimeout` 递归才能"根据上一轮结果决定下一次间隔"，
组件卸载时记得 `clearTimeout`。

---

## 八、打包与部署

```bash
pnpm build         # 产物在 dist/
```

两种部署方式：

**A. 独立静态站点**（推荐，演示用）

```nginx
location / {
    root /path/to/dist;
    try_files $uri $uri/ /index.html;
}
location /api/ { proxy_pass http://127.0.0.1:18080; }
location /ping { proxy_pass http://127.0.0.1:18080; }
```

路由用的是 **hash 模式**，就算不配 `try_files` 也不会 404 —— 直接双击 `dist/index.html` 都能跑。

**B. 塞进后端 jar**

把 `dist/*` 拷到 `area-econ-metrics/src/main/resources/static/`，重新打包。
前后端同源，连 proxy 都不用，一个 jar 起全站。代价是每次改前端都要重新打包后端。

---

## 九、已知限制

| # | 限制 | 生产环境该怎么做 |
|---|---|---|
| 1 | 身份是前端可随意改的 `X-User-Id` | 换成 JWT，身份从令牌解析 |
| 2 | 没有路由守卫 | 有登录后要加，未登录跳登录页 |
| 3 | 导入轮询只在页面打开时进行，关掉页面就断 | 任务状态本来就在库里，重进页面按 taskId 续上即可 |
| 4 | 导出文件落在**本机磁盘**，多实例部署时 A 机器生成的文件 B 机器读不到 | 换成对象存储（S3/OSS），下载接口改成签发预签名 URL |
| 5 | 任务调度是单机的 `ThreadPoolExecutor`，宕机时正在跑的任务只会被标失败，不会自动续跑 | 用持久化队列（RabbitMQ/Redis Stream）或调度框架（XXL-JOB） |
| 6 | 图表没做大数据量降采样 | 统计接口本来就只返回聚合结果，暂时不需要 |
| 7 | 只有深色一套皮肤 | 项目定位是演示，不做第二套色板 |

---

## 十、这个前端"不做什么"

- ❌ 不做登录页。后端就没有登录，前端造一个假的只会让演示更绕。
- ❌ 不 mock 数据。所有页面必须能对着真实后端跑通，否则这个前端就没有存在意义。
- ❌ 不引入第二套 UI 库。Element Plus 一套到底，避免样式打架。
- ❌ 不为了好看改数字。耗时、占比、total 全部来自接口，算错了就修算法，不修展示。
- ❌ 不给"进度条"加假动画。导出的百分比是 `已导行数 / 总行数`，取消后停在 24% 就是停在 24%。
