import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Metode tidak diizinkan." }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Sesi Admin tidak ditemukan. Silakan login ulang." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) {
      console.error("Missing Supabase function environment variables.");
      return reply({ error: "Konfigurasi server belum lengkap. Hubungi administrator." }, 500);
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) return reply({ error: "Sesi login tidak valid atau sudah kedaluwarsa." }, 401);

    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: membership, error: membershipError } = await adminClient
      .from("store_members")
      .select("store_id, role")
      .eq("user_id", userData.user.id)
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();

    if (membershipError || !membership) return reply({ error: "Hanya Admin/Pemilik SeaMart yang boleh membuat akun pengguna." }, 403);

    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "cashier");

    if (name.length < 2 || name.length > 80) return reply({ error: "Nama harus berisi 2 sampai 80 karakter." }, 400);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Format email tidak valid." }, 400);
    if (password.length < 8 || password.length > 72) return reply({ error: "Password harus berisi 8 sampai 72 karakter." }, 400);
    if (!["owner", "cashier"].includes(role)) return reply({ error: "Hak akses tidak valid." }, 400);

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });
    if (createError || !created.user) {
      const message = createError?.message || "Akun tidak dapat dibuat.";
      const status = /already|registered|exists/i.test(message) ? 409 : 400;
      return reply({ error: status === 409 ? "Email ini sudah terdaftar. Gunakan email lain." : message }, status);
    }

    const { error: memberError } = await adminClient.from("store_members").insert({
      store_id: membership.store_id,
      user_id: created.user.id,
      role,
    });
    if (memberError) {
      const { error: rollbackError } = await adminClient.auth.admin.deleteUser(created.user.id);
      if (rollbackError) console.error("Rollback auth user failed:", rollbackError.message);
      console.error("store_members insert failed:", memberError.message);
      return reply({ error: "Akun gagal dihubungkan ke toko SeaMart. Tidak ada akun parsial yang boleh digunakan." }, 500);
    }

    return reply({
      success: true,
      email: created.user.email,
      name,
      role,
      message: "Akun pengguna berhasil dibuat.",
    }, 201);
  } catch (error) {
    console.error("admin-create-user:", error);
    return reply({ error: "Terjadi kesalahan server saat membuat akun pengguna." }, 500);
  }
});
