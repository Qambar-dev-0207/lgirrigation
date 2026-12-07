import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns the current YYYY-MM-DD date key in IST (Asia/Kolkata).
 */
function getTodayKeyIST() {
  return IST_DATE_FORMATTER.format(new Date());
}

/**
 * Generates an ordered array of contiguous YYYY-MM-DD strings ending at `endDateKey`.
 */
function getDateRangeKeys(endDateKey, days) {
  const [year, month, day] = endDateKey.split("-").map(Number);
  const keys = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const dt = new Date(Date.UTC(year, month - 1, day - offset));
    keys.push(dt.toISOString().slice(0, 10));
  }
  return keys;
}

function summarizeSeries(series) {
  let total = 0;
  let peak = { date: series[0]?.date || null, count: 0 };
  for (const item of series) {
    total += item.count;
    if (item.count >= peak.count) {
      peak = { date: item.date, count: item.count };
    }
  }
  return { total, peak };
}

export async function GET() {
  try {
    const db = await getDb();
    const todayKey = getTodayKeyIST();
    const last30Keys = getDateRangeKeys(todayKey, 30);

    const [stats, dailyDocs] = await Promise.all([
      db.collection("stats").findOne({ name: "traffic" }),
      db
        .collection("daily_visitors")
        .find({ date: { $in: last30Keys } })
        .toArray(),
    ]);

    const countsByDate = new Map(
      dailyDocs.map((doc) => [doc.date, typeof doc.count === "number" ? doc.count : 0])
    );

    const daily30 = last30Keys.map((date) => ({
      date,
      count: countsByDate.get(date) || 0,
    }));
    const daily7 = daily30.slice(-7);

    const summary7 = summarizeSeries(daily7);
    const summary30 = summarizeSeries(daily30);

    return NextResponse.json({
      count: stats ? stats.count : 0,
      today: countsByDate.get(todayKey) || 0,
      daily7,
      daily30,
      summary: {
        last7DaysTotal: summary7.total,
        last30DaysTotal: summary30.total,
        peak7: summary7.peak,
        peak30: summary30.peak,
      },
    });
  } catch (error) {
    console.error("Visitors GET error:", error);
    return NextResponse.json({ error: "Failed to fetch visitor count" }, { status: 500 });
  }
}

export async function POST() {
  try {
    const db = await getDb();
    const todayKey = getTodayKeyIST();

    const [result] = await Promise.all([
      db.collection("stats").findOneAndUpdate(
        { name: "traffic" },
        { $inc: { count: 1 } },
        { upsert: true, returnDocument: "after" }
      ),
      db.collection("daily_visitors").updateOne(
        { date: todayKey },
        {
          $inc: { count: 1 },
          $setOnInsert: { date: todayKey, createdAt: new Date() },
        },
        { upsert: true }
      ),
    ]);

    // Support various MongoDB driver versions compatibility
    let count = 1;
    if (result) {
      if (result.count !== undefined) {
        count = result.count;
      } else if (result.value && result.value.count !== undefined) {
        count = result.value.count;
      }
    }

    return NextResponse.json({ count, date: todayKey });
  } catch (error) {
    console.error("Visitors POST error:", error);
    return NextResponse.json({ error: "Failed to increment visitor count" }, { status: 500 });
  }
}
