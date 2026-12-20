import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import StudentForm from "@/components/students/StudentForm";
import { getStudentById } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/students_/$studentId/edit")({
  component: EditStudentRoute,
});

function EditStudentRoute() {
  return (
    <RequireAdmin>
      <EditStudentPage />
    </RequireAdmin>
  );
}

function EditStudentPage() {
  const { studentId } = Route.useParams();
  const fetchStudent = useServerFn(getStudentById);
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetchStudent({ data: { id: studentId } });
        if (!active) return;
        setStudent(res?.student ?? null);
      } catch (err) {
        if (!active) return;
        setError(err?.message || "শিক্ষার্থী পাওয়া যায়নি।");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [studentId, fetchStudent]);

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="শিক্ষার্থীর তথ্য সম্পাদনা"
        subtitle="প্রয়োজনীয় পরিবর্তন করে সংরক্ষণ করুন।"
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : error || !student ? (
        <div className="card-soft px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">{error || "শিক্ষার্থী পাওয়া যায়নি।"}</p>
          <Link
            to="/students"
            className="mt-5 inline-flex items-center justify-center rounded-2xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            তালিকায় ফিরুন
          </Link>
        </div>
      ) : (
        <StudentForm student={student} />
      )}
    </div>
  );
}
