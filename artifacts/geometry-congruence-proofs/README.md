# Triangle Congruence Proofs (Geometry · Triangle Congruence)

Interactive two-column proofs. A set has 12 proofs in five stages:

| Proofs | Stage | Student task |
|---|---|---|
| 1–3 | 1 | Drag statements into place (reasons given) |
| 4–5 | 2 | Drag reasons into place (statements given) |
| 6–8 | 3 | Drag statements and reasons (proof 8 adds a CPCTC row) |
| 9–10 | 4 | Write the proof, no word bank |
| 11–12 | 5 | Write a CPCTC proof, no word bank |

- `proofs.js` builds every diagram from an exact construction (reflection kite, half-turn bowtie, parallelogram with diagonal, isosceles with median/altitude/bisector, overlapping shared-angle triangles, translated triangles on a line), so the givens are true and the triangles really are congruent. Postulates: SSS, SAS, ASA, AAS, HL (HL also on a right kite and a right-triangle bowtie, and in the advanced section on right triangles slid along a line; AAS also on the parallelogram, isosceles and slide figures); CPCTC in proofs 8, 11, 12 by default.
- The checker reads what students write (≅ or =, ∠ or "angle", △ or "triangle", any vertex order that matches, rows 1–3 in any order, reasons such as "def of midpoint", "Side-Angle-Side"), works out what each statement means in the drawn figure, and marks each row.
- **Teacher settings** (hidden in student links): choose which of SSS, SAS, ASA, AAS, HL to include, and CPCTC as *Some proofs* (default: proofs 8, 11, 12), *None* (triangle congruence only; stage 5 becomes stage 4) or *Every proof*. With fewer than five postulates the 12 proofs are spread evenly over the chosen ones and over their figures (each postulate has at least three). Settings live in the link: `#seed=N&post=SAS.HL&cpctc=none&seg=adv`.
- **Segment Addition** is never needed in the 12 main proofs. *Segment Addition proofs: Add an advanced section* (`seg=adv`) appends stage 6: a worked example (rows shown with an explanation each, not graded), then proofs 13 (drag both), 14 and 15 (written; 15 ends with CPCTC in the default mode), all on the slide-along-a-line figure.
- **📋 Copy student link** (header, teacher resources, the unit-page card's *Set up student link*, and the activity viewer) opens a panel where the teacher picks the postulates and CPCTC mode for students, one shared set (answer key matches) or a different set per student, and whether students may change the options. Students can change them by default; unticking adds `&lock=1`, which hides the options in the student view. Opening the page with `?share=1` opens the panel. With the defaults a seed gives the same set as before.
- A CPCTC Prove statement is never a pair that is already a Given or a support row.
- `#seed=N` fixes a set; **New set** makes another. Progress is kept in the browser. Teacher view includes the printable key. Shared student links use `?student=1#seed=N` and hide teacher resources and model answers.
- `node tests/verify-proofs.cjs 400` re-checks the default sets plus 15 teacher-setting combinations independently (givens, diagram quality, model proofs, postulate, CPCTC, every bank distractor, and mutations such as a wrong vertex order or SSA).
