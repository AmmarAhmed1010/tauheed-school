import assert from "node:assert/strict";
import { findSchoolIdentity } from "../lib/school-identity.ts";

const school = {
  teachers: [
    { id: "t1", email: "teacher@school.test", status: "Active" },
    { id: "t2", email: "inactive@school.test", status: "Inactive" },
  ],
  students: [{ id: "s1", email: "student@school.test", status: "Active" }],
};
assert.deepEqual(findSchoolIdentity(school, " TEACHER@school.test "), { role: "Teacher", person_id: "t1" });
assert.equal(findSchoolIdentity(school, "student@school.test"), null);
assert.equal(findSchoolIdentity(school, "inactive@school.test"), null);
assert.equal(findSchoolIdentity(school, "unknown@school.test"), null);
school.students.push({ id: "s2", email: "teacher@school.test", status: "Active" });
assert.deepEqual(findSchoolIdentity(school, "teacher@school.test"), { role: "Teacher", person_id: "t1" });
school.teachers.push({ id: "t3", email: "teacher@school.test", status: "Active" });
assert.equal(findSchoolIdentity(school, "teacher@school.test"), null);
console.log("Passed verified-email identity matching checks.");
