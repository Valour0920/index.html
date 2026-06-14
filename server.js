const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { store, find, findOne, insert, update, remove } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'campus_carpool_secret_key_2026';

// --- Middleware ---
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: '请求过于频繁，请稍后再试' }
});
app.use('/api', apiLimiter);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: '登录尝试过多，请15分钟后再试' }
});

// --- Auth middleware ---
function authRequired(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '请先登录' });
  }
  try {
    req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

function authOptional(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    } catch { /* ignore */ }
  }
  next();
}

// ==================== Auth Routes ====================

app.post('/api/auth/register', (req, res) => {
  const { username, password, nickname, school, student_id, real_name } = req.body;
  if (!username || !password || !nickname || !school || !student_id || !real_name) {
    return res.status(400).json({ error: '请填写所有必填字段（学校、学号、真实姓名）' });
  }
  if (username.length < 2 || username.length > 20) {
    return res.status(400).json({ error: '用户名需2-20个字符' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码至少6位' });
  }
  if (findOne('users', u => u.username === username)) {
    return res.status(409).json({ error: '用户名已被注册' });
  }
  if (findOne('users', u => u.student_id === student_id && u.school === school)) {
    return res.status(409).json({ error: '该学校已存在相同学号，如需帮助请联系管理员' });
  }

  const hash = bcrypt.hashSync(password, 10);
  // New users start as unverified — verification is implicit via student_id + real_name
  const user = insert('users', {
    username, password_hash: hash, nickname, avatar: '',
    school, student_id, real_name, phone: '', is_verified: true
  });
  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
  const { password_hash, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

app.post('/api/auth/login', loginLimiter, (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const user = findOne('users', u => u.username === username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
  const { password_hash, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  const user = findOne('users', u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser });
});

app.put('/api/auth/profile', authRequired, (req, res) => {
  const { nickname, school, phone, student_id, real_name } = req.body;
  const updates = { nickname: nickname || '', school: school || '', phone: phone || '' };
  if (student_id !== undefined) updates.student_id = student_id;
  if (real_name !== undefined) updates.real_name = real_name;
  if (student_id && real_name) updates.is_verified = true;
  update('users', req.user.id, updates);
  const user = findOne('users', u => u.id === req.user.id);
  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser });
});

// ==================== Trip Routes ====================

app.get('/api/trips', authOptional, (req, res) => {
  const { type, departure, destination, date, sort, page = 1, limit = 20 } = req.query;

  let trips = find('trips', t => t.status === 'active');

  if (type && ['offer', 'seek'].includes(type)) {
    trips = trips.filter(t => t.trip_type === type);
  }
  if (departure) {
    trips = trips.filter(t => t.departure.includes(departure));
  }
  if (destination) {
    trips = trips.filter(t => t.destination.includes(destination));
  }
  if (date) {
    trips = trips.filter(t => t.depart_time.startsWith(date));
  }

  // Enrich with user info
  trips = trips.map(t => {
    const u = findOne('users', u => u.id === t.user_id);
    const msgCount = find('messages', m => m.trip_id === t.id).length;
    return {
      ...t,
      nickname: u ? u.nickname : '未知',
      avatar: u ? u.avatar : '',
      school: u ? u.school : '',
      msg_count: msgCount
    };
  });

  // Sort
  switch (sort) {
    case 'earliest': trips.sort((a, b) => a.depart_time.localeCompare(b.depart_time)); break;
    case 'latest':   trips.sort((a, b) => b.depart_time.localeCompare(a.depart_time)); break;
    case 'seats':    trips.sort((a, b) => b.seats_remaining - a.seats_remaining); break;
    default:         trips.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  const total = trips.length;
  const p = parseInt(page);
  const l = parseInt(limit);
  const paged = trips.slice((p - 1) * l, p * l);

  res.json({ trips: paged, total, page: p, totalPages: Math.ceil(total / l) });
});

app.get('/api/trips/:id', authOptional, (req, res) => {
  const id = parseInt(req.params.id);
  const trip = findOne('trips', t => t.id === id);
  if (!trip) return res.status(404).json({ error: '行程不存在' });

  const author = findOne('users', u => u.id === trip.user_id);
  const enriched = {
    ...trip,
    nickname: author ? author.nickname : '未知',
    avatar: author ? author.avatar : '',
    school: author ? author.school : ''
  };

  const participants = find('trip_participants', tp => tp.trip_id === id).map(tp => {
    const u = findOne('users', u => u.id === tp.user_id);
    return { ...tp, nickname: u ? u.nickname : '未知', avatar: u ? u.avatar : '', school: u ? u.school : '' };
  });

  const messages = find('messages', m => m.trip_id === id)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .map(m => {
      const u = findOne('users', u => u.id === m.sender_id);
      return { ...m, sender_name: u ? u.nickname : '未知', sender_avatar: u ? u.avatar : '' };
    });

  res.json({ trip: enriched, participants, messages });
});

app.post('/api/trips', authRequired, (req, res) => {
  const { departure, destination, depart_time, seats, note, trip_type } = req.body;
  if (!departure || !destination || !depart_time) {
    return res.status(400).json({ error: '请填写出发地、目的地和出行时间' });
  }
  if (!seats || seats < 1) {
    return res.status(400).json({ error: '人数至少为1' });
  }

  const trip = insert('trips', {
    user_id: req.user.id, departure, destination, depart_time,
    seats: parseInt(seats), seats_remaining: parseInt(seats),
    note: note || '', trip_type: trip_type || 'offer', status: 'active'
  });
  res.status(201).json({ trip });
});

app.put('/api/trips/:id', authRequired, (req, res) => {
  const id = parseInt(req.params.id);
  const trip = findOne('trips', t => t.id === id && t.user_id === req.user.id);
  if (!trip) return res.status(404).json({ error: '行程不存在或无权操作' });

  const updated = { ...trip, ...req.body };
  update('trips', id, updated);
  res.json({ trip: findOne('trips', t => t.id === id) });
});

app.delete('/api/trips/:id', authRequired, (req, res) => {
  const id = parseInt(req.params.id);
  const trip = findOne('trips', t => t.id === id && t.user_id === req.user.id);
  if (!trip) return res.status(404).json({ error: '行程不存在或无权操作' });

  store.messages = store.messages.filter(m => m.trip_id !== id);
  store.trip_participants = store.trip_participants.filter(tp => tp.trip_id !== id);
  remove('trips', id);
  res.json({ success: true });
});

// ==================== Participant Routes ====================

app.post('/api/trips/:id/join', authRequired, (req, res) => {
  const id = parseInt(req.params.id);
  const trip = findOne('trips', t => t.id === id);
  if (!trip) return res.status(404).json({ error: '行程不存在' });
  if (trip.user_id === req.user.id) return res.status(400).json({ error: '不能加入自己发布的行程' });
  if (trip.status !== 'active') return res.status(400).json({ error: '该行程已结束' });
  if (trip.seats_remaining <= 0) return res.status(400).json({ error: '该行程已满员' });

  const existing = findOne('trip_participants', tp => tp.trip_id === id && tp.user_id === req.user.id);
  if (existing) return res.status(400).json({ error: '您已申请加入该行程' });

  insert('trip_participants', { trip_id: id, user_id: req.user.id, status: 'pending' });
  res.json({ success: true, message: '已发送加入申请' });
});

app.put('/api/trips/:id/participants/:pid', authRequired, (req, res) => {
  const tripId = parseInt(req.params.id);
  const trip = findOne('trips', t => t.id === tripId && t.user_id === req.user.id);
  if (!trip) return res.status(404).json({ error: '行程不存在或无权操作' });

  const { status } = req.body;
  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ error: '无效状态' });
  }

  const pid = parseInt(req.params.pid);
  update('trip_participants', pid, { status });

  if (status === 'accepted') {
    trip.seats_remaining = Math.max(0, trip.seats_remaining - 1);
    update('trips', tripId, { seats_remaining: trip.seats_remaining, status: trip.seats_remaining <= 0 ? 'full' : 'active' });
  }

  res.json({ success: true });
});

// ==================== Message Routes ====================

app.post('/api/trips/:id/messages', authRequired, (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: '请输入留言内容' });
  }

  const tripId = parseInt(req.params.id);
  const trip = findOne('trips', t => t.id === tripId);
  if (!trip) return res.status(404).json({ error: '行程不存在' });

  const msg = insert('messages', {
    trip_id: tripId, sender_id: req.user.id,
    receiver_id: trip.user_id, content: content.trim(), msg_type: 'chat'
  });

  const sender = findOne('users', u => u.id === req.user.id);
  res.status(201).json({
    message: {
      ...msg,
      sender_name: sender ? sender.nickname : '未知',
      sender_avatar: sender ? sender.avatar : ''
    }
  });
});

// ==================== Safety Tips ====================

app.get('/api/safety-tips', (req, res) => {
  const tips = [...store.safety_tips].sort((a, b) => a.id - b.id);
  res.json({ tips });
});

// ==================== User Trips ====================

app.get('/api/user/trips', authRequired, (req, res) => {
  const myTrips = find('trips', t => t.user_id === req.user.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(t => ({
      ...t,
      msg_count: find('messages', m => m.trip_id === t.id).length,
      pending_count: find('trip_participants', tp => tp.trip_id === t.id && tp.status === 'pending').length
    }));

  const joinedTrips = find('trip_participants', tp => tp.user_id === req.user.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(tp => {
      const t = findOne('trips', t => t.id === tp.trip_id);
      if (!t) return null;
      const u = findOne('users', u => u.id === t.user_id);
      return { ...t, nickname: u ? u.nickname : '', school: u ? u.school : '', join_status: tp.status };
    })
    .filter(Boolean);

  res.json({ myTrips, joinedTrips });
});

// ==================== Stats ====================

app.get('/api/stats', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.json({
    totalTrips: find('trips', t => t.status === 'active').length,
    totalUsers: store.users.length,
    todayTrips: find('trips', t => t.status === 'active' && t.depart_time.startsWith(today)).length
  });
});

// ==================== Serve Pages ====================

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/login.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/publish.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'publish.html')));
app.get('/square.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'square.html')));
app.get('/profile.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'profile.html')));
app.get('/safety.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'safety.html')));
app.get('/detail.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'detail.html')));

// ==================== Start ====================

app.listen(PORT, () => {
  console.log(`🚗 校园拼车平台已启动: http://localhost:${PORT}`);
  console.log(`📝 演示账号: xiaoming / 123456  |  xiaohong / 123456  |  david / 123456`);
});
