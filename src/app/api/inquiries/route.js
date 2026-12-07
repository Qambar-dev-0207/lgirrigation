import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { verifyAdminAuth } from "@/lib/auth";

const VALID_STATUSES = ["new", "contacted", "resolved"];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(req) {
  if (!verifyAdminAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const inquiries = await db
      .collection("inquiries")
      .find()
      .sort({ createdAt: -1 })
      .toArray();

    const cleanInquiries = inquiries.map(({ _id, ...item }) => item);
    return NextResponse.json(cleanInquiries);
  } catch (error) {
    console.error("Inquiries GET error:", error);
    return NextResponse.json(
      { error: "Failed to fetch inquiries" },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!name || !email || !phone || !message) {
      return NextResponse.json(
        { error: "Please fill in your name, email, phone number, and inquiry details." },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const now = new Date().toISOString();
    const inquiry = {
      id: `inq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      email,
      phone,
      message,
      status: "new",
      createdAt: now,
    };

    await db.collection("inquiries").insertOne(inquiry);

    const { _id, ...cleanInquiry } = inquiry;
    return NextResponse.json(
      { success: true, inquiry: cleanInquiry },
      { status: 201 }
    );
  } catch (error) {
    console.error("Inquiries POST error:", error);
    return NextResponse.json(
      { error: "Unable to submit inquiry right now. Please try again later." },
      { status: 500 }
    );
  }
}

export async function PUT(req) {
  if (!verifyAdminAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { id, status } = body;

    if (!id || !VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Valid inquiry ID and status (new, contacted, resolved) are required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const result = await db.collection("inquiries").updateOne(
      { id },
      { $set: { status, updatedAt: new Date().toISOString() } }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "Inquiry not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Inquiry status updated" });
  } catch (error) {
    console.error("Inquiries PUT error:", error);
    return NextResponse.json(
      { error: "Failed to update inquiry" },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  if (!verifyAdminAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing inquiry ID" }, { status: 400 });
    }

    const db = await getDb();
    const result = await db.collection("inquiries").deleteOne({ id });

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Inquiry not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Inquiry deleted successfully" });
  } catch (error) {
    console.error("Inquiries DELETE error:", error);
    return NextResponse.json(
      { error: "Failed to delete inquiry" },
      { status: 500 }
    );
  }
}
