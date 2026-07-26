// One-off dummy seeder — 6 runners with daily_records across the challenge window.
// Run: node scripts/seedDummy.cjs   (delete after use)
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(process.cwd(), "db", "stride100.db"));

const START = "2026-07-15";
const DAYS = 12; // 07-15 .. 07-26 (backfill zone, enforcement starts 07-28)

const dateStr = (offset) => {
  const d = new Date(START + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().split("T")[0];
};

// [name, per-day km pattern]. 0 = missed, <1 = sub-1km (missed), >=1 = completed.
const RUNNERS = [
  ["Aarav Mehta",    [3.2, 4.1, 2.8, 5.0, 3.5, 4.4, 6.1, 3.0, 4.2, 5.5, 3.8, 4.0]],
  ["Diya Sharma",    [2.1, 2.5, 0, 3.0, 2.8, 3.1, 2.9, 3.4, 0, 2.6, 3.0, 2.2]],
  ["Kabir Nair",     [5.0, 6.2, 5.5, 7.0, 6.8, 5.9, 8.1, 6.0, 7.2, 6.5, 5.8, 7.0]],
  ["Ananya Rao",     [1.2, 1.5, 1.1, 0, 0.6, 1.3, 1.0, 1.4, 1.6, 0, 1.2, 1.1]],
  ["Rohan Gupta",    [4.0, 0, 3.5, 4.2, 3.8, 0, 4.5, 3.9, 4.1, 4.4, 0, 3.7]],
  ["Ishita Verma",   [3.0, 3.3, 3.1, 3.6, 3.2, 3.4, 3.0, 0, 3.5, 3.1, 3.3, 3.2]],
];

const upUser = db.prepare(`
  INSERT INTO users (user_id, name, avatar_url, updated_at)
  VALUES (@userId, @name, @avatarUrl, unixepoch())
  ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, avatar_url = excluded.avatar_url
`);
const upRec = db.prepare(`
  INSERT INTO daily_records (user_id, date, distance, is_completed, activities, status, settled, admin_override)
  VALUES (@userId, @date, @distance, @isCompleted, '[]', @status, 0, 0)
  ON CONFLICT(user_id, date) DO UPDATE SET
    distance = excluded.distance, is_completed = excluded.is_completed, status = excluded.status
`);

const seed = db.transaction(() => {
  RUNNERS.forEach(([name, pattern], i) => {
    const userId = `dummy-${i + 1}`;
    upUser.run({
      userId,
      name,
      avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`,
    });
    pattern.forEach((km, dayIdx) => {
      const meters = km * 1000;
      const completed = meters >= 1000 ? 1 : 0;
      upRec.run({
        userId,
        date: dateStr(dayIdx),
        distance: meters,
        isCompleted: completed,
        status: completed ? "completed" : "missed",
      });
    });
  });
});

seed();
console.log(`Seeded ${RUNNERS.length} runners x ${DAYS} days.`);
console.log("users:", db.prepare("SELECT COUNT(*) c FROM users").get());
console.log("records:", db.prepare("SELECT COUNT(*) c FROM daily_records").get());
