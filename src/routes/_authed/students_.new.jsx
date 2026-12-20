import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import StudentForm from "@/components/students/StudentForm";

export const Route = createFileRoute("/_authed/students_/new")({
  component: NewStudentRoute,
});

function NewStudentRoute() {
  return (
    <RequireAdmin>
      <div className="w-full space-y-6">
        <PageHeader
          title="নতুন শিক্ষার্থী যোগ করুন"
          subtitle="শিক্ষার্থীর প্রয়োজনীয় তথ্য পূরণ করে সংরক্ষণ করুন।"
        />
        <StudentForm />
      </div>
    </RequireAdmin>
  );
}
