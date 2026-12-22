export const studentEducationProfile = {
  board: "Maharashtra State Board",
  className: "Class 10",
  academicYear: "2025–26",
  semester: "Semester 1",
};

const makeBook = (id, title, subject, board, pages, options = {}) => ({
  id,
  title,
  subject,
  board,
  className: "Class 10",
  academicYear: "2025–26",
  semester: "Semester 1",
  syllabus: "Board-aligned sample resource",
  source: "Board-aligned sample",
  downloadAllowed: true,
  chapters: pages,
  ...options,
});

export const textbookCatalog = [
  makeBook("mh-mathematics-10", "Mathematics · Class 10", "Mathematics", "Maharashtra State Board", [
    { title: "Quadratic Equations", topics: ["Standard form", "Roots and discriminant"], pages: [{ heading: "Understanding quadratic equations", content: ["A quadratic equation is an equation in which the highest power of the variable is two. A common form is ax² + bx + c = 0, where a is not zero.", "To solve one, first identify a, b and c. Factoring, completing the square and the quadratic formula are useful methods; choose the one that makes the work easiest to follow."] }, { heading: "The discriminant", content: ["For ax² + bx + c = 0, the discriminant is D = b² − 4ac. It helps describe the roots before you calculate them.", "If D is positive there are two distinct real roots; if D is zero there is one repeated real root; if D is negative there are no real roots."] }] },
    { title: "Arithmetic Progressions", topics: ["Common difference", "The nth term"], pages: [{ heading: "Recognising a pattern", content: ["An arithmetic progression is a sequence in which the difference between consecutive terms stays constant. This fixed value is called the common difference, d.", "For first term a, common difference d and term number n, the nth term is aₙ = a + (n − 1)d. Check the first few terms to confirm that the rule fits the sequence."] }] },
    { title: "Coordinate Geometry", topics: ["Distance formula", "Section formula"], pages: [{ heading: "Points on a plane", content: ["A point in the coordinate plane is described by an ordered pair (x, y). The horizontal coordinate is written first, followed by the vertical coordinate.", "The distance between (x₁, y₁) and (x₂, y₂) is the square root of (x₂ − x₁)² + (y₂ − y₁)². Sketching the points is a useful way to check the result."] }] },
  ]),
  makeBook("mh-science-10", "Science & Technology · Class 10", "Science", "Maharashtra State Board", [
    { title: "Electricity and Circuits", topics: ["Current and voltage", "Ohm's law"], pages: [{ heading: "Current in a circuit", content: ["Electric current describes the rate at which electric charge flows through a conductor. In a simple circuit, a cell provides energy and a closed path lets charge flow.", "Potential difference is the energy transferred per unit charge between two points. A voltmeter is connected in parallel when measuring it in a classroom circuit."] }, { heading: "Ohm's law", content: ["For a conductor under suitable constant physical conditions, current is proportional to potential difference. The relationship is often written V = IR.", "Resistance R describes how strongly a component opposes current. Use consistent units and draw the circuit before substituting values."] }] },
    { title: "Light and Reflection", topics: ["Ray diagrams", "Image properties"], pages: [{ heading: "Tracing light", content: ["A ray diagram uses straight lines and arrows to show the direction in which light travels. A normal is drawn perpendicular to a reflecting surface at the point where a ray meets it.", "The angle of incidence and angle of reflection are measured from the normal. A careful labelled diagram helps keep the geometry clear."] }] },
    { title: "Environmental Systems", topics: ["Food webs", "Ecosystem balance"], pages: [{ heading: "Connected ecosystems", content: ["An ecosystem includes living organisms and the non-living environment with which they interact. Energy moves through feeding relationships, while matter is recycled.", "A food web shows that organisms may depend on several other organisms. A change to one population can affect many parts of the web."] }] },
  ]),
  makeBook("mh-english-10", "English Language Skills · Class 10", "English", "Maharashtra State Board", [
    { title: "Reading for Meaning", topics: ["Main idea", "Evidence and inference"], pages: [{ heading: "Read with a purpose", content: ["Begin by asking what the passage is mainly about. Headings, topic sentences and repeated ideas often provide useful clues.", "An inference is a conclusion supported by details in the text. Separate what the author states directly from what the evidence suggests."] }] },
    { title: "Clear Paragraphs", topics: ["Topic sentences", "Supporting details"], pages: [{ heading: "Build a paragraph", content: ["A focused paragraph develops one main idea. A topic sentence introduces it, and supporting sentences explain it with reasons, examples or evidence.", "Use transitions to show how ideas relate. Read the paragraph aloud and remove sentences that do not support its central point."] }] },
  ]),
  makeBook("cbse-mathematics-10", "Mathematics · Class 10", "Mathematics", "CBSE", [
    { title: "Real Numbers", topics: ["Prime factorisation", "Fundamental theorem"], pages: [{ heading: "Prime factorisation", content: ["A prime number has exactly two positive factors: one and itself. Every composite positive integer can be expressed as a product of primes.", "A factor tree is one way to find the prime factorisation. Compare the prime factors of two numbers when finding their highest common factor or lowest common multiple."] }] },
  ]),
  makeBook("cbse-science-10", "Science · Class 10", "Science", "CBSE", [
    { title: "Chemical Reactions", topics: ["Representing reactions", "Conservation of mass"], pages: [{ heading: "From words to equations", content: ["A chemical equation represents a reaction using formulas. Reactants are written on the left and products on the right, with an arrow between them.", "A balanced equation has the same number of atoms of each element on both sides. Adjust coefficients rather than changing the chemical formulas."] }] },
  ]),
  makeBook("icse-physics-10", "Physics Concepts · Class 10", "Physics", "ICSE", [
    { title: "Force and Motion", topics: ["Speed and velocity", "Acceleration"], pages: [{ heading: "Describing motion", content: ["Speed is distance travelled per unit time. Velocity also includes direction, so a change of direction can change velocity even when speed stays constant.", "Acceleration measures the rate of change of velocity. Select a positive direction and keep the sign convention consistent in calculations."] }] },
  ]),
];

export const sampleTeacherResources = [
  {
    id: "teacher-algebra-pack",
    title: "Algebra revision pack",
    subject: "Mathematics",
    board: "Maharashtra State Board",
    className: "Class 10",
    academicYear: "2025–26",
    semester: "Semester 1",
    syllabus: "Teacher-assigned reference",
    source: "Teacher-assigned",
    fileName: "algebra-revision-pack.pdf",
    downloadAllowed: true,
    chapters: [{ title: "Teacher resource", topics: ["Practice and revision"], pages: [{ heading: "Algebra revision pack", content: ["Your teacher assigned this supplementary resource for Mathematics, Class 10.", "The original file is not connected to this demo. This sample page is provided to preview the reading workflow."] }] }],
  },
];
