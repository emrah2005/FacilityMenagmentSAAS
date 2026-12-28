import { z } from "zod";
import { requireWorkspace } from "@/lib/auth/session";
import { isId } from "@/lib/records";

const missing = () => new Response("Not found", { status: 404 });

// Sends the file through the app, so that each view is checked again and no link to the
// storage exists that could be passed on. The database rules decide who may see it.
export async function GET(
  _request: Request,
  { params }: RouteContext<"/documents/[id]">,
) {
  const { id } = await params;
  const { supabase } = await requireWorkspace();
  if (!isId(id)) return missing();
  const { data, error } = await supabase
    .from("documents")
    .select("title, mime_type, file_name")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return missing();
  const document = z
    .object({
      title: z.string(),
      mime_type: z.enum(["application/pdf", "image/jpeg"]),
      file_name: z.string(),
    })
    .parse(data);
  const { data: file } = await supabase.storage
    .from("documents")
    .download(document.file_name);
  if (!file) return missing();
  const isPhoto = document.mime_type === "image/jpeg";
  const name = encodeURIComponent(
    `${document.title}${isPhoto ? ".jpg" : ".pdf"}`,
  ).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16)}`);
  return new Response(file, {
    headers: {
      "Content-Type": document.mime_type,
      // A PDF is saved, not opened inside the app's own address.
      "Content-Disposition": `${isPhoto ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}
