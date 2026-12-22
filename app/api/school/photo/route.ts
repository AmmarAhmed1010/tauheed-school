import { NextRequest } from "next/server";
import { prepareStudentPhoto } from "@/lib/student-photo";
import { authenticate, bearerToken, configured, json, sameOrigin, setSession } from "@/lib/supabase-server";
import { RecordServiceError, saveStudentPhoto } from "@/lib/school-records-server";

export async function POST(req: NextRequest) {
  if (!configured() || (!bearerToken(req) && !sameOrigin(req))) return json({ error: "Request denied." }, 403);
  try {
    const auth = await authenticate(req);
    if (!auth) return json({ error: "Sign in required." }, 401);
    if (auth.account.role !== "Management") return json({ error: "School management access required." }, 403);
    if (Number(req.headers.get("content-length") || 0) > 5500000) return json({ error: "Photo must be under 5 MB." }, 413);
    const form = await req.formData();
    const student = String(form.get("student") || "");
    if (!student || student.length > 200) return json({ error: "Invalid student." }, 400);
    let image: string | null = null;
    if (form.get("remove") !== "true") {
      const file = form.get("photo");
      if (!(file instanceof File) || !file.size || file.size > 5000000) return json({ error: "Choose an image under 5 MB." }, 400);
      try {
        const input = Buffer.from(await file.arrayBuffer());
        image = (await prepareStudentPhoto(input)).toString("base64");
      } catch { return json({ error: "The image could not be decoded." }, 400); }
    }
    const result = await saveStudentPhoto(auth.account, auth.userId, student, image, String(form.get("version") || ""));
    const res = json(result);
    if (auth.session) setSession(res, auth.session);
    return res;
  } catch (error) {
    return json({ error: error instanceof RecordServiceError ? error.message : "Could not save the photo." },
      error instanceof RecordServiceError ? error.status : 503);
  }
}
