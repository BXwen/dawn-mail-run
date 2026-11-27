# 黎明邮路 / Dawn Mail Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/BXwen/dawn-mail-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/BXwen/dawn-mail-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

驾驶水上邮机，在黎明时分给海上的岛村送信。参赛作品：[make.fun「Make the best flight game」赏金页](https://make.fun/bounty/best-flight-game-20261126-0057)。

## 玩法与目标

在天亮前的四分钟内送完五封邮件。飞穿岛村上空的金色投递环即可送达；留意空速、高度与燃油，在土跑道上平稳着陆并刹车停稳两秒即可加满油。

## 操作

| 输入 | 操作 |
| --- | --- |
| Enter / 点击开启晨间邮航 | 开始游戏 |
| W / S | 增加 / 减小油门 |
| ↑ / ↓ | 抬头 / 低头 |
| A、D / ←、→ | 左转 / 右转，自动倾斜 |
| 鼠标移动 | 水平微调转向 |
| Space | 空中减速 / 地面刹车 |
| C | 切换追逐视角与驾驶舱视角 |
| P / Esc | 暂停 / 继续 |
| M | 静音 / 开启声音 |
| R（结算后） | 再飞一次 |
| Enter（暂停或结算后） | 返回标题 |

也可使用 HUD 按钮切换视角、暂停和静音；触屏设备提供屏幕飞行按键。

## 本地运行

在项目根目录执行以下任一命令：

```sh
node serve.ts
```

使用服务启动时打印的本机地址，打开 `/game/index.html`。

或使用 Python：

```sh
python3 -m http.server
```

然后打开 `http://localhost:8000/game/index.html`。请通过 HTTP 服务访问，以便浏览器正常加载 ES module。

## 技术

- Three.js r149 已随项目 vendored，位于 `game/vendor/three.min.js`。
- 纯静态 HTML、CSS 和 JavaScript ES module，无需构建或安装依赖。
- 零外部网络请求：脚本全部从本地静态服务加载；海岛、飞机、天空、海面和仪表贴图均由代码生成，声音使用 Web Audio 合成。

## 截图镜头

根目录 `shots.json` 按文件名列出四个镜头，第一张为封面。将 query 加在 `/game/index.html` 后：

| 图片 | Query | 固定模拟步数（每步 1/60 秒） |
| --- | --- | --- |
| `1-panorama.jpg` | `?shot=panorama&seed=1` | 225 |
| `2-takeoff.jpg` | `?shot=takeoff&seed=1` | 105 |
| `3-ring.jpg` | `?shot=ring&seed=1` | 372 |
| `4-cockpit.jpg` | `?shot=cockpit&seed=1` | 210 |

镜头通过自动驾驶和正常飞行、碰撞与投递规则推进，朝最近的待投递环飞行并预判前方地形。起飞镜头从灯塔岛现有土跑道的静止地面状态开始；其余镜头从普通开局的空中状态开始。`seed` 控制全新世界的程序化布景；相同 seed、镜头和视口对应相同模拟帧。模拟完成后保留 HUD，隐藏瞬时提示与投递闪光，停止主循环并冻结画面；调整窗口大小只重绘，不推进时间。不带 `shot` 参数时按正常流程游玩。
