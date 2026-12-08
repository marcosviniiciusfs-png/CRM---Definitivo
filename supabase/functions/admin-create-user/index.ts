import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, x-admin-token, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Validate admin token
    const adminToken = req.headers.get("x-admin-token");
    if (!adminToken) {
      return new Response(JSON.stringify({ error: "Token admin obrigatório" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: validToken, error: tokenError } = await adminClient.rpc("validate_admin_token", {
      p_token: adminToken,
    });
    if (tokenError || !validToken) {
      return new Response(JSON.stringify({ error: "Token inválido ou expirado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Parse body
    const body = await req.json();
    const { name, email, password } = body;

    if (!name || !email || !password) {
      return new Response(JSON.stringify({ error: "Nome, email e senha são obrigatórios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (password.length < 8) {
      return new Response(JSON.stringify({ error: "A senha deve ter pelo menos 8 caracteres" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create auth user (email auto-confirmed).
    // Email duplicado é detectado pelo próprio Auth: listUsers() só devolve a 1ª página (50 contas).
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });

    if (authError) {
      const msg = authError.message || "";
      const duplicado = authError.code === "email_exists" || /already (been )?registered|already exists/i.test(msg);
      return new Response(JSON.stringify({
        error: duplicado ? `O email ${email} já tem conta no CRM. Use outro email ou redefina a senha da conta existente.` : msg,
      }), {
        status: duplicado ? 409 : 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = authData.user.id;

    // Create profile
    const { error: profileError } = await adminClient
      .from("profiles")
      .upsert({
        id: userId,
        user_id: userId,
        full_name: name,
        updated_at: new Date().toISOString(),
      });

    if (profileError) {
      console.error("[admin-create-user] Profile error:", profileError);
    }

    // Create organization
    const { data: orgData, error: orgError } = await adminClient
      .from("organizations")
      .insert({ name: `Organização de ${name}` })
      .select("id")
      .single();

    if (orgError || !orgData) {
      return new Response(JSON.stringify({ error: "Erro ao criar organização: " + (orgError?.message || "desconhecido") }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Add user as owner of the organization
    const { error: memberError } = await adminClient
      .from("organization_members")
      .insert({
        user_id: userId,
        organization_id: orgData.id,
        role: "owner",
      });

    if (memberError) {
      return new Response(JSON.stringify({ error: "Erro ao adicionar como owner: " + memberError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: { id: userId, email, name },
        organization_id: orgData.id,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("[admin-create-user] Error:", err);
    const message = err instanceof Error ? err.message : "Erro interno";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
