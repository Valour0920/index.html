# CampusPool 校园拼车平台

面向高校学生的拼车信息撮合网站，纯信息匹配，不收费、不对接网约车司机，主打学生结伴出行。

## 技术栈

- **后端**: Node.js + Express
- **认证**: JWT + bcryptjs
- **数据存储**: JSON 文件（无需安装数据库）
- **前端**: 原生 HTML/CSS/JS，零框架依赖

## 快速开始

```bash
# 安装依赖
npm install

# 启动服务
npm start
```

浏览器打开 `http://localhost:3000`

## 演示账号

| 用户名 | 密码 | 学校 | 认证状态 |
|--------|------|------|----------|
| xiaoming | 123456 | 清华大学 | 已认证 |
| xiaohong | 123456 | 北京大学 | 已认证 |
| david | 123456 | 浙江大学 | 已认证 |

## 项目结构

```
campus-carpool/
├── server.js              # Express 服务端，所有 API 路由
├── database.js            # JSON 文件数据层 + 种子数据
├── package.json           # 项目配置
├── .gitignore
├── public/
│   ├── index.html         # 首页
│   ├── login.html         # 登录 / 注册（含学校选择+学号认证）
│   ├── square.html        # 拼车广场（筛选+搜索+分页）
│   ├── publish.html       # 发布行程（需登录）
│   ├── detail.html        # 行程详情（留言+加入申请）
│   ├── profile.html       # 个人中心（行程管理+资料编辑）
│   ├── safety.html        # 安全提示页
│   ├── css/
│   │   └── style.css      # 全局样式（浅蓝+白色，极简风格）
│   └── js/
│       └── main.js        # 公共 JS（认证、导航、API、工具函数）
```

## API 接口

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | /api/auth/register | 注册（需学校+学号+姓名） | - |
| POST | /api/auth/login | 登录 | - |
| GET | /api/auth/me | 获取当前用户 | 是 |
| PUT | /api/auth/profile | 更新资料 | 是 |
| GET | /api/trips | 行程列表（筛选+分页） | 可选 |
| GET | /api/trips/:id | 行程详情+留言+参与者 | 可选 |
| POST | /api/trips | 发布行程 | 是 |
| PUT | /api/trips/:id | 修改行程 | 是（本人） |
| DELETE | /api/trips/:id | 删除行程 | 是（本人） |
| POST | /api/trips/:id/join | 申请加入 | 是 |
| PUT | /api/trips/:id/participants/:pid | 处理加入申请 | 是（发布者） |
| POST | /api/trips/:id/messages | 发送留言 | 是 |
| GET | /api/safety-tips | 安全提示列表 | - |
| GET | /api/user/trips | 我的行程+参与行程 | 是 |
| GET | /api/stats | 平台统计 | - |

## 功能特性

- 🎓 **身份认证** — 学校下拉选择 + 学号 + 真实姓名，已认证用户标识
- 🛡 **安全提示** — 内置8条出行安全指南 + 出行公约
- 💬 **同行留言** — 行程内实时留言沟通
- 🔍 **搜索筛选** — 按类型/出发地/目的地/日期筛选，多排序方式
- 📱 **响应式** — 电脑端和移动端自适应
- 🎨 **极简设计** — 浅蓝+白主题，无广告，无冗余装饰
