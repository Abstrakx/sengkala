import type { MissionDefinition } from "./types";

/** Bab 03: raw SQL string concatenation (CWE-89). */
export const babBanaspati: MissionDefinition = {
  id: "banaspati",
  chapter: 3,
  difficulty: "adept",
  cwe: "CWE-89",
  title: "BANASPATI: SQL Flame",
  epithet: "Auth Burner",
  summary:
    "String-concatenated login query lets Banaspati burn past auth via OR 1=1 injection.",
  objective:
    "A real user and password must still build a working lookup (Gate 1), while a payload like ' OR 1=1 -- must never change the shape of the query (Gate 2).",
  fileName: "login-query.js",
  language: "javascript",
  sinkLine: 5,
  sprite: "/sprites/banaspati.jpg",
  vulnerableCode: `// Legacy login query (2011)
function login(db, username, password) {
  const sql = "SELECT * FROM users WHERE name = '" + username +
    "' AND pass = '" + password + "'";
  return db.query(sql);
}
`,
  referencePatch: `// Legacy login query (2011)
function login(db, username, password) {
  const sql = "SELECT * FROM users WHERE name = ? AND pass = ?";
  return db.query(sql, [username, password]);
}
`,
  functionalCases: [
    { label: "Valid credentials", input: "budi / rahasia", expected: "1 matching row" },
  ],
  exploitPayloads: ["' OR 1=1 --", "x' OR 'a'='a"],
  hints: [
    "Look at line 3. username and password are glued into the SQL text with +. A quote character in the input closes the string early, and whatever follows is read by the database as SQL, such as OR 1=1.",
    "Question: how can the database receive the query shape and the user values separately, so values can never be read as SQL?",
    "Use a parameterized query. Put placeholders in the SQL text and pass the values as a separate parameters argument to db.query. Rewrite the query, then re-run the ritual.",
  ],
  postmortem: {
    title: "WHY YOUR PATCH STOPPED THE BANASPATI EXPLOIT",
    body: "With placeholders the database parses the statement first and binds the values afterwards. The text ' OR 1=1 -- becomes one harmless string compared against the name column, so the query shape cannot change.",
  },
};
