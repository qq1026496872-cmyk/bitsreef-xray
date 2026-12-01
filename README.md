# 舰队标准化部署（Fleet）

一套镜像、一套脚本、一组参数打天下。换平台只是换一个部署入口。

## 协议按地形选

| 地形 | 协议 | 说明 |
|---|---|---|
| 裸机 / VPS，有公网端口 | Shadowsocks（`PROTOCOL=ss`） | 简单直接，`ssserver`，密码 + 加密方式 |
| PaaS，只有 Web 入口 | VLESS+WebSocket+TLS（`PROTOCOL=vless-ws`） | 借 HTTPS 的门进出，平台 TLS 终止后走 WS 到应用 |
| 直连，需要强伪装 | VLESS+REALITY（`PROTOCOL=vless-reality`） | 直连 TCP 443，REALITY 伪装成目标站 |

## 同一组参数（params.env.example）

- `PROTOCOL`：`ss` / `vless-ws` / `vless-reality`
- `PORT`：监听端口（PaaS 由平台注入 `$PORT`）
- `UUID`：VLESS 身份（每节点一个）
- `WS_PATH`：VLESS+WS 路径（以 `/` 开头）
- `PASSWORD` / `METHOD`：Shadowsocks（默认 `aes-256-gcm`）
- `PRIVATE_KEY` / `SHORT_ID` / `SNI` / `DEST`：REALITY（`xray x25519` 生成密钥对）
- `PUBLIC_HOST` / `PUBLIC_PORT` / `REMARK`：Node.js 适配器的 `/sub` 链接用

## 两个入口（同一套参数）

- **容器平台**（Docker / Unikraft / Cloady / ZevCloud 等）：用 `Dockerfile` 构建舰队镜像，`entrypoint.sh` 按 `PROTOCOL` 起服务。镜像内含 xray + shadowsocks-rust。
- **Node.js PaaS**（DataOnline / ACLClouds / cWeb 等，无 Docker）：用 `app.js` + `package.json`，只跑 `vless-ws`，监听 `0.0.0.0:$PORT`，`/sub` 返回本节点链接。

## 平台入口对照（换平台只换这里）

| 平台 | 入口 | 协议 | 备注 |
|---|---|---|---|
| Vultr 免费机 / Weeny / 任意 VPS | Docker 或直接跑 `entrypoint.sh` | `ss` 或 `vless-reality` | 有公网端口；SS 最简单，REALITY 最能藏 |
| Unikraft / Cloady / ZevCloud | 仓库里的 `Dockerfile` | `vless-ws` | 容器平台，走镜像 |
| DataOnline / ACLClouds / cWeb | 上传 `app.js` + `package.json` | `vless-ws` | Node.js PaaS，无 Docker |
| AWS 新加坡（xray 直装） | 直接跑 xray + `xray-vless-reality.json.template` | `vless-reality` | 已有 reality-ipv6 |

## 本地验证（2026-11-24，沙箱）

三种协议都跑通了：xray `vless-ws`、Node.js `app.js`（`vless-ws`，`/sub` 正常）、xray `vless-reality`（握手成功）、shadowsocks-rust `ssserver` + `sslocal`。验证方法是本机回环取目标文件（`FLEET-WS-OK` / `FLEET-SS-OK`），不是只看进程起来。

## 统一订阅交付

- 注册表：`sub/nodes.yaml`（节点全量链接，加节点只改这里）
- 生成：`sub/gen-sub.py` → `subscription.txt`（明文）+ `subscription.b64`（Base64）
- 托管：Vultr 免费机 `45.76.247.183:8888`，systemd 服务 `fleet-sub.service`，文件在 `/usr/local/etc/fleet-sub/`
- **订阅链接（手机上只刷新这个）**：`http://45.76.247.183:8888/subscription.b64`
- 明文版：`http://45.76.247.183:8888/subscription.txt`
- 更新流程：改 `nodes.yaml` → 跑 `gen-sub.py` → scp 到 Vultr 的 `/usr/local/etc/fleet-sub/` → 手机刷新订阅。

当前订阅 12 条节点（2026-11-24）：AWS-SG-v6、Home-US-WS、Home-KR-WS、Home-JP-WS、Oxylabs-Dedicated、UR-Verizon、DataOnline-VN-IP、DataOnline-VN、ACLClouds-FR、Cloady-JP、Unikraft-SG、Unikraft-US。AWS-US（54.183.61.226）暂未收录：它的 UUID/端口只在 SG 的 `/etc/xsub/links.txt` 里，沙箱读不到，仍在旧 xsub 订阅里，下次进 AWS 控制台时并入。

## 注意

- 密钥/UUID/密码只放 `params.env` 与 `nodes.yaml`，不要进公开仓库的 README。
- 换平台先看该平台的部署入口（Docker 还是 Node.js、要不要绑卡、有没有代理/VPN 禁令），再套舰队包，不要只看公开页。
