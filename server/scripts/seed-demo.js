/**
 * Creates (or resets) the demo account with a few monitors and generated history,
 * so the dashboard, charts and incident list have something to show right away.
 *
 *   npm run seed            (from the repo root, uses server/.env)
 *
 * Only the demo user's own data is deleted and recreated. After seeding, the
 * scheduler keeps checking the demo monitors for real.
 */
import bcrypt from 'bcryptjs';
import { env, isProduction } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';
import { DAY, DEMO_MONITORS, DEMO_USER, createRandom, generateHistory } from './demoData.js';

async function seed() {
  if (isProduction && !process.argv.includes('--allow-production')) {
    throw new Error('Refusing to seed a production database. Add --allow-production to do it.');
  }

  await connectDB(env.MONGODB_URI);
  const now = Date.now();
  const random = createRandom(42);

  const user = await User.findOneAndUpdate(
    { email: DEMO_USER.email },
    {
      $set: {
        name: DEMO_USER.name,
        passwordHash: await bcrypt.hash(DEMO_USER.password, env.BCRYPT_ROUNDS),
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  // Start from a clean slate, but only for the demo user.
  const oldMonitorIds = await Monitor.find({ owner: user._id }).distinct('_id');
  await Promise.all([
    Check.deleteMany({ monitor: { $in: oldMonitorIds } }),
    Incident.deleteMany({ owner: user._id }),
    Monitor.deleteMany({ owner: user._id }),
  ]);

  let checkCount = 0;
  let incidentCount = 0;
  for (const [slot, config] of DEMO_MONITORS.entries()) {
    const { checks, incidents, state } = generateHistory(config, now, random);
    const createdAt = new Date(now - config.historyDays * DAY);

    const monitor = new Monitor({
      owner: user._id,
      name: config.name,
      url: config.url,
      method: config.method ?? 'GET',
      intervalMinutes: config.intervalMinutes,
      expectedStatus: config.expectedStatus ?? null,
      isActive: !config.pausedAgo,
      slot, // its place in the per-user monitor limit
      ...state,
      nextCheckAt: new Date(now), // the scheduler checks it for real on its next tick
      createdAt,
      updatedAt: createdAt,
    });
    await monitor.save({ timestamps: false }); // keep the back-dated createdAt

    await Check.insertMany(checks.map((check) => ({ ...check, monitor: monitor._id })));
    await Incident.insertMany(
      incidents.map((incident) => ({ ...incident, monitor: monitor._id, owner: user._id })),
    );
    checkCount += checks.length;
    incidentCount += incidents.length;
  }

  console.log(
    `Demo account ready: ${DEMO_USER.email} / ${DEMO_USER.password} ` +
      `(${DEMO_MONITORS.length} monitors, ${checkCount} checks, ${incidentCount} incidents)`,
  );
}

seed()
  .catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
