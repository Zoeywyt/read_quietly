# Read Quietly · 微信读书悬浮阅读

一个面向 Windows 大屏办公场景的桌面阅读窗口。使用微信读书官方网页扫码登录；切换到阅读页后，可让页面背景透明、文字悬浮在其他窗口上方。登录和阅读始终在同一个网页会话内完成。

## 使用示例

以下为 Windows 实际使用画面，展示书架、正文阅读和置顶阅读窗口。

### 主页界面

![透明书架浮窗叠加在工作窗口上](docs/bookshelf.webp)

### 阅读界面

![透明阅读窗口叠加在工作窗口上](docs/reading-page.webp)

### 悬浮界面效果示例

![置顶阅读窗口和其他应用同时显示](docs/overlay.webp)


## 本地运行

要求：Windows 10/11、Node.js 20 或更高版本。电脑能正常访问 [微信读书网页版](https://weread.qq.com/)。

```powershell
git clone https://github.com/Zoeywyt/read_quietly.git D:\code\Read_quietly
cd D:\code\Read_quietly
npm ci
npm start
```

如果仓库刚创建且没有 `package-lock.json`，改用 `npm install`。首次启动先在窗口内用微信扫码登录，进入一本书的阅读页后点击顶部 `▣` 进入透明模式。透明模式中把鼠标移到最上方可以找到拖动条与快捷按钮；拖动窗口边缘可调整大小。

打包 Windows 安装版与便携版：

```powershell
npm run build:win
```

输出在 `dist` 目录。开发检查：`npm run check`。

## 操作

| 快捷键 | 行为 |
| --- | --- |
| `Ctrl+Alt+Q` | 立即隐藏 / 恢复窗口；隐藏后程序留在托盘 |
| `Ctrl+Alt+R` | 切换正常网页 / 透明阅读 |
| `Ctrl+Alt+↑` | 上一页 |
| `Ctrl+Alt+↓` | 下一页 |
| `Ctrl+Alt+X` | 开关鼠标穿透；穿透时用快捷键关闭后再拖动窗口 |

顶部工具条可调整文字字号、透明度、返回首页和隐藏窗口；透明模式文字固定为白色。托盘右键菜单可恢复窗口、切换模式、翻页和退出。浏览器的登录状态存放在 Electron 的独立持久会话中，窗口坐标与排版设置保存在应用数据目录。

## 工作方式

- 始终加载 `https://weread.qq.com/`，直接使用微信读书网页本身显示书架和内容。
- 应用启动后默认进入透明模式；透明模式同时适用于首页、书架、扫码登录页和阅读页。
- 页面内的预加载脚本只设置 CSS 与快捷操作，不读取 Cookie、不调用章节接口，也不下载整本书。
- 将阅读页的背景和导航装饰变透明，保留官方正文 DOM 与原有会话。站点改版时，可能需要调整 `src/preload.js` 中的 CSS 选择器。

## 项目结构

```text
src/main.js       窗口、托盘、全局快捷键、导航限制和本地配置
src/preload.js    阅读页透明样式、顶部控件和翻页
src/logic.js      独立的地址校验和配置范围校验
test/logic.test.js 关键安全与配置边界检查
```

## 已知边界

此应用需要在真实 Windows 桌面上用本人账号确认扫码登录、微信读书不同书籍排版和阅读进度同步。网页阅读模式与章节样式由微信读书维护；如新版页面重排，透明样式或翻页选择器可能需更新。某些快捷键如被其他应用占用，Electron 会在终端输出 `Shortcut unavailable`。当前版本仅实现 Windows 构建脚本。

项目代码独立编写，参考了 [艾特阅读](https://github.com/dengcb/weixin-reader-desktop)、[ColorTxt](https://github.com/ssnangua/ColorTxt) 等项目的功能思路，没有复制其源码。Read Quietly 与腾讯及微信读书没有关联。
