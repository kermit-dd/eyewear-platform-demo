# 丹阳眼镜样板店 H5 Demo

这是一个单商户眼镜选购与 AR 试戴 Demo，当前以零依赖静态 H5 方式运行。视觉采用雾蓝科技与米白纸张的编辑感布局，包含商品筛选、镜框尺寸、镜框对比、摄像头试戴、PD 或标准参考卡片尺寸校准、购买意向和验光信息填写。

## 启动

项目只需要 Node.js 和 Python 3：

```bash
npm test
npm run build
npm run dev
```

启动后打开 `http://127.0.0.1:4173`。摄像头权限通常需要 localhost 或 HTTPS。首次进入试戴时，浏览器会请求摄像头权限，人脸模型会从 CDN 加载。

## 手机和微信测试

在电脑和手机连接同一个 Wi‑Fi 时，可以让 Demo 监听局域网：

```bash
npm run dev:lan
```

查看电脑的局域网 IP，然后在手机微信中打开：

```text
http://电脑局域网IP:4174
```

这个地址可以测试首页、挑镜框、尺寸详情、对比和购买意向表单。微信内的摄像头试戴需要 HTTPS，局域网 HTTP 地址会显示提示并保留商品浏览能力。要在微信里验证真实试戴，需要把当前静态目录部署到带 HTTPS 的静态托管，再把 HTTPS 地址发到微信中打开。

当前已配置 Sites HTTPS 发布入口。更新代码后先执行 `npm run prepare:site`，再发布 `dist/` 目录。

当前可直接在手机微信中打开的 HTTPS Demo：

```text
https://danyang-eyewear-demo.sugaryclock12.chatgpt.site
```

GitHub Pages Demo：

```text
https://kermit-dd.github.io/eyewear-platform-demo/
```

当前页面采用 Apple 风格的浅灰底、白色内容面和蓝色操作按钮，跟随系统浅色 / 深色，规则见 `docs/superpowers/specs/2026-12-24-apple-visual-design.md`。改动 JS 或 CSS 后，要把 `index.html` 和 `src/` 里所有 `?v=` 换成同一个新版本号。

GitHub 仓库：<https://github.com/kermit-dd/eyewear-platform-demo>

## 主要路径

- 首页：商户介绍和精选镜框
- 挑镜框：按风格筛选，查看尺寸和价格
- 商品详情：镜片宽、鼻梁宽、镜片高、镜腿长、镜框总宽
- 试戴：摄像头、人脸关键点、镜框切换和大小校准
- 按尺寸试戴：输入 PD，或使用默认宽度 85.6 mm 的标准参考卡片对齐校准，给出脸宽与镜框推荐
- 对比：最多同时比较三款镜框
- 配镜需求：姓名、手机号、备注、验光单图片或 PDF、左右眼 S / PD / C / A 和散光开关

## 数据和租户

- 默认商户配置在 `src/config/tenant.js`。
- 演示商品在 `src/data/seed.js`。
- 每个 SKU 都带 `tenantId`，后续接入 CloudBase 或正式后端时可以迁移为租户表和商品表。
- 购买意向目前保存在浏览器 `localStorage`，没有上传人脸图像和验光单文件内容。

## AR 试戴说明

`src/features/tryon/tryon.js` 在浏览器内动态加载 MediaPipe Face Landmarker，组件和模型放在 `assets/vendor/mediapipe/`，不依赖国外站点。摄像头拒绝、浏览器不支持或模型加载失败时，页面会显示状态提示，仍保留镜框选择和大小校准区域。按尺寸试戴支持两种校准方式。输入 PD 时直接使用瞳距换算，标准参考卡片模式需要把实体卡片放在脸旁，并拖动参考框与卡片宽度重合。参考卡片和人脸都只在本机处理，不上传照片。结果用于相对推荐和试戴预览。

镜框素材默认使用 `assets/frames/` 下的透明 PNG，当前 Demo 已包含香槟金、玳瑁、晶透和酒红猫眼四种真实材质样式。渲染会按素材原始宽高比显示，避免镜框变形。后续可以替换为商户实拍商品图或 GLB，并在商品的 `tryOnAsset` 中设置比例和偏移校准。

## 后续接入小程序

领域数据和尺寸适配逻辑在 `src/domain/`，页面流程按移动端小程序信息架构组织。下一阶段可以将这些模块迁移到微信小程序壳，并把 AR 适配替换为小程序端 SDK。
