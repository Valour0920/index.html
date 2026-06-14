/**
 * JSON file-based data store.
 * Simple persistence without native compilation dependencies.
 */
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data.json');

// --- In-memory store ---
let store = {
  users: [],
  trips: [],
  messages: [],
  trip_participants: [],
  safety_tips: [],
  _counters: { users: 0, trips: 0, messages: 0, participants: 0, tips: 0 }
};

// --- Load from disk ---
if (fs.existsSync(DATA_FILE)) {
  try {
    store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    // Ensure _counters exists for older data files
    if (!store._counters) {
      store._counters = {
        users: store.users.length,
        trips: store.trips.length,
        messages: store.messages.length,
        participants: (store.trip_participants || []).length,
        tips: (store.safety_tips || []).length
      };
    }
    if (!store.trip_participants) store.trip_participants = [];
    if (!store.safety_tips) store.safety_tips = [];
  } catch (e) {
    console.error('Failed to load data file, starting fresh:', e.message);
  }
}

// --- Persist to disk (debounced) ---
let saveTimeout = null;
function save() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf-8');
  }, 100);
}

// --- Query helpers ---

function nextId(table) {
  return ++store._counters[table];
}

function find(table, predicate) {
  return (store[table] || []).filter(predicate);
}

function findOne(table, predicate) {
  return (store[table] || []).find(predicate);
}

function insert(table, record) {
  const arr = store[table];
  const newRecord = { ...record, id: nextId(table), created_at: new Date().toISOString() };
  arr.push(newRecord);
  save();
  return newRecord;
}

function update(table, id, updates) {
  const arr = store[table];
  const idx = arr.findIndex(r => r.id === id);
  if (idx === -1) return null;
  arr[idx] = { ...arr[idx], ...updates };
  save();
  return arr[idx];
}

function remove(table, id) {
  const arr = store[table];
  const idx = arr.findIndex(r => r.id === id);
  if (idx === -1) return false;
  arr.splice(idx, 1);
  save();
  return true;
}

// --- Seed data ---
const bcrypt = require('bcryptjs');

if (store.safety_tips.length === 0) {
  const tips = [
    ['出行前确认身份', '拼车前请确认对方的学生身份，可要求查看学生证或校园卡。建议通过学校官方渠道验证对方身份。', 'identity'],
    ['选择公共场所集合', '建议在校门口、教学楼、图书馆等人流量大的公共场所集合上车，避免在偏僻地点等候。', 'location'],
    ['分享行程给朋友', '出发前将拼车信息（车牌号、出发地、目的地、预计到达时间）分享给室友或好友，保持通讯畅通。', 'share'],
    ['保持手机畅通', '出行期间确保手机电量充足，保持与家人朋友的联系。如遇紧急情况，第一时间拨打110报警。', 'emergency'],
    ['结伴出行更安全', '尽量与熟悉的同学一起拼车，避免单独与陌生人同行。如条件允许，优先选择同性拼车。', 'companion'],
    ['注意车辆信息', '上车前核对车辆品牌、颜色、车牌号是否与发布信息一致，拍照留存车辆信息。', 'vehicle'],
    ['拒绝不合理要求', '如对方提出绕路、加价、改变目的地等不合理要求，应果断拒绝并终止拼车。', 'refuse'],
    ['使用正规平台', '建议通过学校官方渠道或信誉良好的平台发布和获取拼车信息，避免使用不明来源的拼车群。', 'platform']
  ];
  for (const [title, content, category] of tips) {
    insert('safety_tips', { title, content, category });
  }
}

if (store.users.length === 0) {
  const hash = bcrypt.hashSync('123456', 10);
  insert('users', { username: 'xiaoming', password_hash: hash, nickname: '小明', avatar: '', school: '清华大学', student_id: '2021001001', real_name: '张明', phone: '13800001001', is_verified: true });
  insert('users', { username: 'xiaohong', password_hash: hash, nickname: '小红', avatar: '', school: '北京大学', student_id: '2021002001', real_name: '李红', phone: '13800001002', is_verified: true });
  insert('users', { username: 'david', password_hash: hash, nickname: 'David', avatar: '', school: '浙江大学', student_id: '2021003001', real_name: '王伟', phone: '13800001003', is_verified: true });
}

if (store.trips.length === 0) {
  insert('trips', { user_id: 1, departure: '清华大学', destination: '北京南站', depart_time: '2026-06-15 14:00', seats: 3, seats_remaining: 2, note: '有行李箱，顺路的同学一起~', trip_type: 'offer', status: 'active' });
  insert('trips', { user_id: 2, departure: '北京大学', destination: '首都国际机场', depart_time: '2026-06-15 16:30', seats: 2, seats_remaining: 1, note: '去机场接人，可带1人', trip_type: 'offer', status: 'active' });
  insert('trips', { user_id: 3, departure: '浙江大学（紫金港）', destination: '杭州东站', depart_time: '2026-06-16 09:00', seats: 4, seats_remaining: 3, note: '周末回家，顺路带人，车费AA', trip_type: 'offer', status: 'active' });
  insert('trips', { user_id: 1, departure: '北京南站', destination: '清华大学', depart_time: '2026-06-16 18:00', seats: 2, seats_remaining: 2, note: '从南站回学校，有人一起吗', trip_type: 'seek', status: 'active' });
  insert('trips', { user_id: 2, departure: '首都国际机场', destination: '北京大学', depart_time: '2026-06-15 20:00', seats: 1, seats_remaining: 1, note: '晚上航班到达，求拼车回学校', trip_type: 'seek', status: 'active' });
}

module.exports = { store, find, findOne, insert, update, remove, save };
