"""Authentic English IELTS Academic & CEFR Placement (A1–C2) datasets."""

EN_GRAMMAR_QUESTIONS = [
    # --- A1 (5) ---
    {
        "id": "eg01", "number": 1, "level": "A1", "category": "present_simple",
        "question": "My sister ___ in a hospital in Bishkek.",
        "options": ["work", "works", "working", "is work"],
        "correct": 1,
        "explanation": "Third-person singular ('my sister') takes '-s' in Present Simple: works.",
    },
    {
        "id": "eg02", "number": 2, "level": "A1", "category": "articles",
        "question": "He wants to become ___ engineer after university.",
        "options": ["a", "an", "the", "—"],
        "correct": 1,
        "explanation": "Use 'an' before a singular countable noun starting with a vowel sound ('engineer').",
    },
    {
        "id": "eg03", "number": 3, "level": "A1", "category": "past_simple",
        "question": "We ___ to Issyk-Kul last summer.",
        "options": ["go", "goed", "went", "gone"],
        "correct": 2,
        "explanation": "'Go' is irregular; its Past Simple form is 'went'.",
    },
    {
        "id": "eg04", "number": 4, "level": "A1", "category": "quantifiers",
        "question": "There isn't ___ milk left in the fridge.",
        "options": ["many", "some", "any", "a few"],
        "correct": 2,
        "explanation": "Use 'any' with uncountable nouns ('milk') in negative sentences.",
    },
    {
        "id": "eg05", "number": 5, "level": "A1", "category": "prepositions",
        "question": "The exam starts ___ 9:00 a.m. ___ Monday.",
        "options": ["in / on", "at / on", "on / at", "at / in"],
        "correct": 1,
        "explanation": "Use 'at' for exact clock times and 'on' for days of the week.",
    },
    # --- A2 (5) ---
    {
        "id": "eg06", "number": 6, "level": "A2", "category": "comparatives",
        "question": "This textbook is much ___ than the one we used last year.",
        "options": ["more clear", "clearer", "clearest", "most clear"],
        "correct": 1,
        "explanation": "One-syllable adjective 'clear' forms its comparative with '-er': clearer.",
    },
    {
        "id": "eg07", "number": 7, "level": "A2", "category": "present_perfect",
        "question": "I ___ never ___ sushi before.",
        "options": ["have / ate", "did / eat", "have / eaten", "has / eaten"],
        "correct": 2,
        "explanation": "Present Perfect uses 'have/has + past participle' (eaten) for life experience.",
    },
    {
        "id": "eg08", "number": 8, "level": "A2", "category": "modals",
        "question": "You ___ wear a seatbelt in the car; it's the law.",
        "options": ["might", "must", "could", "would"],
        "correct": 1,
        "explanation": "'Must' expresses strong obligation or legal requirement.",
    },
    {
        "id": "eg09", "number": 9, "level": "A2", "category": "past_continuous",
        "question": "While I ___ dinner, the lights suddenly went out.",
        "options": ["cooked", "was cooking", "am cooking", "have cooked"],
        "correct": 1,
        "explanation": "Past Continuous ('was cooking') describes a background action interrupted by Past Simple.",
    },
    {
        "id": "eg10", "number": 10, "level": "A2", "category": "gerund_infinitive",
        "question": "She enjoys ___ science documentaries in the evening.",
        "options": ["to watch", "watch", "watching", "watched"],
        "correct": 2,
        "explanation": "The verb 'enjoy' is always followed by a gerund (-ing).",
    },
    # --- B1 (5) ---
    {
        "id": "eg11", "number": 11, "level": "B1", "category": "conditionals",
        "question": "If I ___ more time, I would learn a third language.",
        "options": ["have", "had", "will have", "would have"],
        "correct": 1,
        "explanation": "Second Conditional (unreal present): If + Past Simple ('had'), ... would + verb.",
    },
    {
        "id": "eg12", "number": 12, "level": "B1", "category": "passive_voice",
        "question": "The new library ___ by the mayor next week.",
        "options": ["will open", "will be opened", "is opening", "has opened"],
        "correct": 1,
        "explanation": "Future Passive ('will be + past participle') is required because the library receives the action.",
    },
    {
        "id": "eg13", "number": 13, "level": "B1", "category": "relative_clauses",
        "question": "The professor ___ lecture we attended won a national award.",
        "options": ["who", "which", "whose", "whom"],
        "correct": 2,
        "explanation": "'Whose' shows possession ('the professor's lecture').",
    },
    {
        "id": "eg14", "number": 14, "level": "B1", "category": "reported_speech",
        "question": "She told me that she ___ the report the previous day.",
        "options": ["finished", "has finished", "had finished", "finishes"],
        "correct": 2,
        "explanation": "In reported speech, Past Simple shifts back to Past Perfect ('had finished').",
    },
    {
        "id": "eg15", "number": 15, "level": "B1", "category": "used_to",
        "question": "It took me a month to get ___ early every morning.",
        "options": ["use to wake up", "used to waking up", "used to wake up", "using to wake up"],
        "correct": 1,
        "explanation": "'Get used to' is followed by a noun or gerund (-ing): 'get used to waking up'.",
    },
    # --- B2 (5) ---
    {
        "id": "eg16", "number": 16, "level": "B2", "category": "third_conditional",
        "question": "If they ___ the warning earlier, the flood damage would have been much smaller.",
        "options": ["received", "would receive", "had received", "have received"],
        "correct": 2,
        "explanation": "Third Conditional (past unreal): If + Past Perfect ('had received'), ... would have + V3.",
    },
    {
        "id": "eg17", "number": 17, "level": "B2", "category": "contrast_linkers",
        "question": "___ the tight deadline, the engineering team delivered the prototype on schedule.",
        "options": ["Although", "Despite", "However", "Whereas"],
        "correct": 1,
        "explanation": "'Despite' is a preposition followed by a noun phrase ('the tight deadline'); 'although' needs a clause.",
    },
    {
        "id": "eg18", "number": 18, "level": "B2", "category": "modal_deduction",
        "question": "The streets are completely wet; it ___ heavily during the night.",
        "options": ["must rain", "must have rained", "should have rained", "can't rain"],
        "correct": 1,
        "explanation": "'Must have + V3' expresses strong logical deduction about a past event.",
    },
    {
        "id": "eg19", "number": 19, "level": "B2", "category": "causative",
        "question": "We are going to ___ our laboratory equipment calibrated next Monday.",
        "options": ["make", "have", "do", "let"],
        "correct": 1,
        "explanation": "Causative structure 'have + object + past participle' means arranging for someone to do a service.",
    },
    {
        "id": "eg20", "number": 20, "level": "B2", "category": "academic_collocation",
        "question": "The study provides compelling evidence ___ the link between sleep and memory consolidation.",
        "options": ["supporting", "doing", "making", "holding"],
        "correct": 0,
        "explanation": "Academic collocation: 'evidence supporting a link/hypothesis'.",
    },
    # --- C1 (5) ---
    {
        "id": "eg21", "number": 21, "level": "C1", "category": "inversion",
        "question": "Not only ___ the experiment's efficiency, but it also reduced energy waste by 40%.",
        "options": ["the new method improved", "did the new method improve", "improved the new method", "has improved the new method"],
        "correct": 1,
        "explanation": "Negative adverbial 'Not only' at the start of a sentence triggers subject-auxiliary inversion: 'did the new method improve'.",
    },
    {
        "id": "eg22", "number": 22, "level": "C1", "category": "subjunctive",
        "question": "The ethics committee recommended that every participant ___ informed consent in writing.",
        "options": ["signs", "signed", "sign", "is signing"],
        "correct": 2,
        "explanation": "Mandative subjunctive after 'recommend that' uses the bare infinitive ('sign').",
    },
    {
        "id": "eg23", "number": 23, "level": "C1", "category": "participle_clauses",
        "question": "___ from satellite imagery, the glacier has retreated by nearly 300 metres since 2010.",
        "options": ["Judging", "Judged", "Having judged", "To judge"],
        "correct": 0,
        "explanation": "Fixed discourse participle expression: 'Judging from...' (= based on the evidence of).",
    },
    {
        "id": "eg24", "number": 24, "level": "C1", "category": "mixed_conditional",
        "question": "Had she accepted the fellowship in Zurich, she ___ leading that research group now.",
        "options": ["will be", "would have been", "would be", "were"],
        "correct": 2,
        "explanation": "Mixed conditional (past condition -> present result): inverted 'Had she accepted..., she would be ... now'.",
    },
    {
        "id": "eg25", "number": 25, "level": "C1", "category": "hedging_academic",
        "question": "The correlation is statistically significant; ___, causation cannot be inferred without a controlled trial.",
        "options": ["nonetheless", "consequently", "furthermore", "likewise"],
        "correct": 0,
        "explanation": "'Nonetheless' introduces a contrast/qualification, matching the logical shift from correlation to caution about causation.",
    },
    # --- C2 (5) ---
    {
        "id": "eg26", "number": 26, "level": "C2", "category": "inversion_advanced",
        "question": "Little ___ that the seemingly minor anomaly in the dataset would overturn a decade of consensus.",
        "options": ["the researchers suspected", "did the researchers suspect", "suspected the researchers", "had suspected the researchers"],
        "correct": 1,
        "explanation": "'Little' with negative meaning at sentence start requires auxiliary inversion: 'Little did the researchers suspect'.",
    },
    {
        "id": "eg27", "number": 27, "level": "C2", "category": "cleft_emphasis",
        "question": "___ was the sheer scale of urban sprawl that caught municipal planners off guard.",
        "options": ["That", "What", "It", "There"],
        "correct": 2,
        "explanation": "It-cleft structure: 'It was [focus] that [relative clause]'.",
    },
    {
        "id": "eg28", "number": 28, "level": "C2", "category": "lexis_precision",
        "question": "The committee's report was praised for its ___ critique of fiscal policy, avoiding partisan rhetoric.",
        "options": ["incisive", "decisive", "recessive", "permissive"],
        "correct": 0,
        "explanation": "'Incisive' means sharply analytical and clear-thinking — exact C2 collocation with 'critique'.",
    },
    {
        "id": "eg29", "number": 29, "level": "C2", "category": "prepositional_verbs",
        "question": "The new regulation is tantamount ___ an outright ban on single-use plastics.",
        "options": ["with", "for", "to", "as"],
        "correct": 2,
        "explanation": "Fixed academic phrase: 'be tantamount to' (= equivalent in effect to).",
    },
    {
        "id": "eg30", "number": 30, "level": "C2", "category": "concession_fronting",
        "question": "___ the findings may appear, they remain consistent with thermodynamic limits.",
        "options": ["However counterintuitive", "Despite counterintuitive", "Even though counterintuitive", "No matter counterintuitive"],
        "correct": 0,
        "explanation": "Concessive fronting: 'However + adjective + subject + verb' ('However counterintuitive the findings may appear').",
    },
]


EN_LISTENING_SECTIONS = [
    {
        "id": "en_l1",
        "section_number": 1,
        "title": "Section 1: University Library Orientation",
        "context": "A new postgraduate student speaks with a librarian about study rooms, borrowing limits, and digital archives.",
        "audio_lines": [
            {"speaker": "Librarian", "text": "Good morning! Welcome to the Central Academic Library. Are you registering for a postgraduate card today?"},
            {"speaker": "Student", "text": "Yes, I just started my Master's in Data Science. How many books can I borrow at once?"},
            {"speaker": "Librarian", "text": "Postgraduate students can borrow up to twenty books for a standard loan period of four weeks. Undergraduates are limited to twelve."},
            {"speaker": "Student", "text": "That's generous. What about the quiet study rooms on the third floor? Do I need to book them?"},
            {"speaker": "Librarian", "text": "Yes, group rooms must be reserved online at least two hours in advance. You can keep a room for a maximum of three hours per day."},
            {"speaker": "Student", "text": "And if I return a high-demand textbook late, what is the fine?"},
            {"speaker": "Librarian", "text": "Standard items have no fines anymore, but short-loan coursebooks incur a charge of two pounds per day. Also, our 24-hour reading wing opens at 8 p.m. with your student ID card."},
        ],
        "questions": [
            {
                "id": "el_q01", "number": 1, "type": "gap_fill",
                "prompt": "How many books can a postgraduate student borrow at one time? (Write a number or word)",
                "answer": ["20", "twenty"],
                "explanation": "The librarian says: 'Postgraduate students can borrow up to twenty books'.",
            },
            {
                "id": "el_q02", "number": 2, "type": "gap_fill",
                "prompt": "Standard loan period for postgraduates is ___ weeks.",
                "answer": ["4", "four"],
                "explanation": "Standard loan period is 'four weeks'.",
            },
            {
                "id": "el_q03", "number": 3, "type": "mcq",
                "prompt": "Where are the quiet study rooms located?",
                "options": ["First floor", "Second floor", "Third floor", "Basement"],
                "answer": "Third floor",
                "explanation": "The student asks about 'the quiet study rooms on the third floor'.",
            },
            {
                "id": "el_q04", "number": 4, "type": "gap_fill",
                "prompt": "Group rooms must be booked at least ___ hours in advance.",
                "answer": ["2", "two"],
                "explanation": "'Reserved online at least two hours in advance.'",
            },
            {
                "id": "el_q05", "number": 5, "type": "mcq",
                "prompt": "Which items still carry a late return fine?",
                "options": ["All standard books", "Short-loan coursebooks", "Magazines only", "No items at all"],
                "answer": "Short-loan coursebooks",
                "explanation": "Standard items have no fines, 'but short-loan coursebooks incur a charge of two pounds per day'.",
            },
            {
                "id": "el_q06", "number": 6, "type": "gap_fill",
                "prompt": "What is required to enter the 24-hour reading wing after 8 p.m.? (2 words)",
                "answer": ["student id", "id card", "student id card"],
                "explanation": "'Opens at 8 p.m. with your student ID card.'",
            },
        ],
    },
    {
        "id": "en_l2",
        "section_number": 2,
        "title": "Section 2: Lecture on Agrivoltaics (Solar Farming)",
        "context": "An environmental engineering lecturer explains how combining solar panels with agriculture reduces water evaporation and boosts efficiency.",
        "audio_lines": [
            {"speaker": "Lecturer", "text": "Today we are examining agrivoltaics — the dual use of land for both solar photovoltaic panels and crop cultivation."},
            {"speaker": "Lecturer", "text": "A common misconception is that shade always harms agriculture. In arid regions, partial shading from elevated solar panels lowers soil temperatures and cuts water evaporation by up to thirty percent."},
            {"speaker": "Lecturer", "text": "Remarkably, the relationship is mutually beneficial. As crops transpire moisture, they cool the underside of the solar panels. Because photovoltaic cells lose efficiency when overheated, this natural cooling can raise electricity output by roughly three to eight percent."},
            {"speaker": "Lecturer", "text": "Not every crop thrives underneath panels, however. Shade-tolerant vegetables such as lettuce, spinach, and berries perform strongly, whereas sun-intensive grains like wheat often see slight yield reductions."},
            {"speaker": "Lecturer", "text": "The main barrier to rapid adoption is not technical but financial: elevated mounting steel increases upfront capital costs by around twenty-five percent compared with ground-level solar farms."},
        ],
        "questions": [
            {
                "id": "el_q07", "number": 7, "type": "mcq",
                "prompt": "What does 'agrivoltaics' combine on the same land?",
                "options": ["Wind turbines and forestry", "Solar panels and crop farming", "Hydroelectric dams and fisheries", "Greenhouses and geothermal heating"],
                "answer": "Solar panels and crop farming",
                "explanation": "Dual use of land for both solar photovoltaic panels and crop cultivation.",
            },
            {
                "id": "el_q08", "number": 8, "type": "gap_fill",
                "prompt": "Partial shading in arid regions can reduce water evaporation by up to ___ percent.",
                "answer": ["30", "thirty", "30%"],
                "explanation": "Cuts water evaporation by up to thirty percent.",
            },
            {
                "id": "el_q09", "number": 9, "type": "mcq",
                "prompt": "Why do crops improve solar panel electricity output?",
                "options": ["They reflect extra sunlight", "They clean dust off panels", "Transpiration cools the panels", "Roots stabilize the steel poles"],
                "answer": "Transpiration cools the panels",
                "explanation": "Crops transpire moisture and cool the underside of solar cells, preventing heat-induced efficiency loss.",
            },
            {
                "id": "el_q10", "number": 10, "type": "mcq",
                "prompt": "Which crop is mentioned as potentially suffering a slight yield drop under panels?",
                "options": ["Lettuce", "Spinach", "Berries", "Wheat"],
                "answer": "Wheat",
                "explanation": "'Sun-intensive grains like wheat often see slight yield reductions.'",
            },
            {
                "id": "el_q11", "number": 11, "type": "mcq",
                "prompt": "What is identified as the primary obstacle to wider adoption?",
                "options": ["Lack of sunlight", "Higher upfront mounting cost", "Shortage of farmers", "Grid incompatibility"],
                "answer": "Higher upfront mounting cost",
                "explanation": "The main barrier is financial: elevated mounting steel raises upfront capital costs.",
            },
            {
                "id": "el_q12", "number": 12, "type": "gap_fill",
                "prompt": "Elevated steel structures increase capital costs by approximately ___ percent.",
                "answer": ["25", "twenty-five", "twenty five", "25%"],
                "explanation": "'Increases upfront capital costs by around twenty-five percent.'",
            },
        ],
    },
]


EN_READING_PASSAGES = [
    {
        "id": "en_r1",
        "title": "Passage 1: The Economics of Urban Green Corridors",
        "category": "Urban Planning & Ecology",
        "paragraphs": [
            "For much of the twentieth century, municipal budgets treated city parks primarily as aesthetic amenities rather than essential infrastructure. When fiscal pressures mounted, maintenance funds for green spaces were frequently among the first items to be reduced. Over the past fifteen years, however, urban economists and hydrologists have reframed interconnected parks — known as 'green corridors' — as cost-saving public utilities.",
            "One of the most measurable financial returns comes from stormwater management. Traditional 'grey infrastructure' relies on concrete drains and underground tunnels to channel heavy rainfall rapidly away from streets. As extreme precipitation events intensify, upgrading concrete pipes becomes prohibitively expensive. By contrast, permeable green corridors absorb rainfall directly into soil and tree roots, reducing peak runoff volume by 35 to 60 percent in pilot districts studied in Copenhagen and Singapore.",
            "Green corridors also mitigate the urban heat island effect. Asphalt and dark rooftops retain solar radiation, leaving dense city centres up to 4°C warmer than surrounding rural areas. Continuous tree canopies lower street-level temperatures through shade and evapotranspiration, which in turn reduces peak summer electricity demand for air conditioning. Epidemiological studies further link shaded pedestrian routes to lower rates of heat-related hospital admissions among elderly residents.",
            "Nevertheless, urban planners caution that green corridors are not without unintended social consequences. When neglected industrial waterways or railway lines are converted into attractive linear parks, property values in adjacent neighbourhoods often surge. Without accompanying affordable-housing safeguards, long-term lower-income residents can be priced out — a phenomenon researchers term 'green gentrification'.",
        ],
        "questions": [
            {
                "id": "er_q01", "number": 1, "type": "tfng",
                "prompt": "During the twentieth century, city parks were consistently protected from budget cuts.",
                "answer": "FALSE",
                "explanation": "Paragraph 1 states maintenance funds for green spaces were 'frequently among the first items to be reduced'.",
            },
            {
                "id": "er_q02", "number": 2, "type": "tfng",
                "prompt": "Pilot studies in Copenhagen and Singapore showed green corridors can cut peak stormwater runoff by over a third.",
                "answer": "TRUE",
                "explanation": "Paragraph 2 reports a reduction of '35 to 60 percent' (over one third = 33.3%).",
            },
            {
                "id": "er_q03", "number": 3, "type": "tfng",
                "prompt": "Singapore spent more money on green corridors than Copenhagen did.",
                "answer": "NOT GIVEN",
                "explanation": "Both cities are mentioned as pilot sites, but their relative spending is never compared.",
            },
            {
                "id": "er_q04", "number": 4, "type": "mcq",
                "prompt": "How do continuous tree canopies lower summer electricity demand?",
                "options": [
                    "By generating bio-energy from leaves",
                    "By cooling streets and reducing air-conditioning use",
                    "By blocking wind from reaching buildings",
                    "By powering underground water pumps",
                ],
                "answer": "By cooling streets and reducing air-conditioning use",
                "explanation": "Paragraph 3 explains that shade and evapotranspiration lower temperatures, reducing peak air-conditioning demand.",
            },
            {
                "id": "er_q05", "number": 5, "type": "gap_fill",
                "prompt": "What term do researchers use when new parks drive up rents and displace lower-income residents? (2 words)",
                "answer": ["green gentrification"],
                "explanation": "Paragraph 4 explicitly defines this as 'green gentrification'.",
            },
            {
                "id": "er_q06", "number": 6, "type": "mcq",
                "prompt": "What is the author's main purpose in the final paragraph?",
                "options": [
                    "To argue that cities should stop building parks",
                    "To highlight an equity risk that requires policy safeguards",
                    "To prove that railways are more valuable than parks",
                    "To show that property taxes always decline near parks",
                ],
                "answer": "To highlight an equity risk that requires policy safeguards",
                "explanation": "Paragraph 4 warns of displacement 'without accompanying affordable-housing safeguards'.",
            },
        ],
    },
    {
        "id": "en_r2",
        "title": "Passage 2: Cognitive Load and Deep Reading in the Digital Era",
        "category": "Cognitive Psychology",
        "paragraphs": [
            "Reading on paper and reading on screens involve identical words, yet meta-analyses of over 170,000 participants conducted by literacy researchers reveal a persistent 'screen inferiority effect' for informational texts. While comprehension of short narrative stories shows little difference between media, readers tackling complex expository passages on screens consistently score slightly lower on inference and detail-recall tasks than those reading printed pages.",
            "Cognitive psychologists attribute this gap to two interacting factors. First, printed books provide fixed spatial landmarks: readers subconsciously remember whether a key argument appeared near the top-left of a page or roughly two-thirds through the chapter. Continuous vertical scrolling on screens removes these physical anchors, increasing working-memory load when reconstructing an argument's structure.",
            "Second, digital devices are strongly associated with rapid skimming, notifications, and multitasking. Researchers call this the 'shallowing hypothesis': because people routinely use phones and laptops for quick messaging and news headlines, they bring a faster, less reflective mindset even when reading academic articles. Importantly, when participants are explicitly trained to slow down, annotate text, and disable alerts, the comprehension gap narrows substantially.",
        ],
        "questions": [
            {
                "id": "er_q07", "number": 7, "type": "tfng",
                "prompt": "The screen inferiority effect is equally large for short fiction stories and complex informational texts.",
                "answer": "FALSE",
                "explanation": "Paragraph 1 says 'short narrative stories shows little difference', whereas complex expository passages show lower scores.",
            },
            {
                "id": "er_q08", "number": 8, "type": "tfng",
                "prompt": "Physical page positions help readers remember where information appeared in a printed book.",
                "answer": "TRUE",
                "explanation": "Paragraph 2 explains printed books provide 'fixed spatial landmarks' that aid memory.",
            },
            {
                "id": "er_q09", "number": 9, "type": "tfng",
                "prompt": "Older adults experience a much larger screen inferiority effect than teenagers.",
                "answer": "NOT GIVEN",
                "explanation": "Age-group comparisons are not mentioned in the passage.",
            },
            {
                "id": "er_q10", "number": 10, "type": "gap_fill",
                "prompt": "The theory that habitual quick browsing leads to less reflective screen reading is called the ___ hypothesis. (1 word)",
                "answer": ["shallowing"],
                "explanation": "Paragraph 3 names this the 'shallowing hypothesis'.",
            },
            {
                "id": "er_q11", "number": 11, "type": "mcq",
                "prompt": "According to the passage, how can digital reading comprehension be improved?",
                "options": [
                    "By increasing screen brightness",
                    "By slowing down, annotating, and turning off alerts",
                    "By reading only fiction on laptops",
                    "By switching to smaller phone screens",
                ],
                "answer": "By slowing down, annotating, and turning off alerts",
                "explanation": "Paragraph 3 notes that slowing down, annotating, and disabling alerts substantially narrows the gap.",
            },
            {
                "id": "er_q12", "number": 12, "type": "mcq",
                "prompt": "Why does continuous vertical scrolling increase cognitive load?",
                "options": [
                    "It makes fonts harder to read",
                    "It removes fixed spatial anchors used to map text structure",
                    "It forces readers to buy more hardware",
                    "It translates sentences automatically",
                ],
                "answer": "It removes fixed spatial anchors used to map text structure",
                "explanation": "Paragraph 2 directly links vertical scrolling to the loss of physical spatial anchors.",
            },
        ],
    },
]


EN_WRITING_PROMPTS = {
    "task1": [
        {
            "id": "en_w1_energy",
            "task_type": "task1",
            "title": "Task 1 (Academic): Global Renewable Energy Share (2015–2025)",
            "prompt": (
                "The chart data below shows the share of electricity generated from solar, wind, and hydro "
                "sources in three regions (Europe, Asia-Pacific, Central Asia) between 2015 and 2025. "
                "Summarise the information by selecting and reporting the main features, and make comparisons where relevant. "
                "(Minimum 150 words)"
            ),
            "data_summary": (
                "Europe: Solar 4% -> 14%, Wind 11% -> 24%, Hydro 16% -> 15%.\n"
                "Asia-Pacific: Solar 2% -> 16%, Wind 4% -> 13%, Hydro 14% -> 13%.\n"
                "Central Asia: Solar 0.5% -> 6%, Wind 0.5% -> 4%, Hydro 22% -> 21%."
            ),
            "keywords": ["solar", "wind", "hydro", "europe", "asia", "percent", "increase", "growth", "share", "electricity", "compare", "trend"],
        },
        {
            "id": "en_w1_uni",
            "task_type": "task1",
            "title": "Task 1 (Academic): University Graduate Employment by Field",
            "prompt": (
                "The table compares employment rates within six months of graduation across four fields "
                "(Computer Science 91%, Medicine 95%, Engineering 84%, Humanities 68%) in 2024. "
                "Summarise the key figures and highlight major contrasts. (Minimum 150 words)"
            ),
            "data_summary": "Medicine 95% | Computer Science 91% | Engineering 84% | Humanities 68%.",
            "keywords": ["graduate", "employment", "medicine", "computer", "engineering", "humanities", "highest", "lowest", "rate", "percent"],
        },
    ],
    "task2": [
        {
            "id": "en_w2_ai_edu",
            "task_type": "task2",
            "title": "Task 2 (Essay): Artificial Intelligence in Schools",
            "prompt": (
                "Some educators argue that AI tutors will personalize learning and reduce inequality, "
                "while others fear students will become overly dependent on automated answers. "
                "Discuss both views and give your own opinion. (Minimum 250 words)"
            ),
            "keywords": ["ai", "artificial", "intelligence", "students", "teachers", "learning", "education", "dependent", "critical", "thinking", "opinion"],
        },
        {
            "id": "en_w2_remote",
            "task_type": "task2",
            "title": "Task 2 (Essay): Remote Work and Urban Life",
            "prompt": (
                "An increasing number of professionals now work remotely rather than commuting to city offices. "
                "Do the advantages of this trend outweigh the disadvantages? (Minimum 250 words)"
            ),
            "keywords": ["remote", "work", "office", "commute", "advantage", "disadvantage", "productivity", "city", "balance", "social"],
        },
    ],
}


EN_SPEAKING_SETS = [
    {
        "id": "en_sp1",
        "title": "Set 1: Technology, Learning & Future Careers",
        "part1": [
            {"id": "esp1_p1_q1", "question": "Do you prefer studying alone or in a group? Why?"},
            {"id": "esp1_p1_q2", "question": "What digital tools or apps help you most in your daily routine?"},
            {"id": "esp1_p1_q3", "question": "How has your hometown changed over the last five years?"},
        ],
        "part2": {
            "id": "esp1_p2",
            "title": "Cue Card: Describe a skill you learned recently that was challenging.",
            "bullets": [
                "What the skill is",
                "How and where you learned it",
                "What difficulties you faced",
                "And explain why this skill is useful to you now",
            ],
        },
        "part3": [
            {"id": "esp1_p3_q1", "question": "Should universities focus more on practical skills or theoretical knowledge?"},
            {"id": "esp1_p3_q2", "question": "How might automation change the job market for young graduates in the next decade?"},
        ],
    },
    {
        "id": "en_sp2",
        "title": "Set 2: Environment, Travel & Culture",
        "part1": [
            {"id": "esp2_p1_q1", "question": "What kind of outdoor activities are popular in your country?"},
            {"id": "esp2_p1_q2", "question": "Do you enjoy visiting historical places? Why or why not?"},
            {"id": "esp2_p1_q3", "question": "How do you usually travel around your city?"},
        ],
        "part2": {
            "id": "esp2_p2",
            "title": "Cue Card: Describe a natural place in your country that you would recommend to visitors.",
            "bullets": [
                "Where it is located",
                "What people can see and do there",
                "When the best time to visit is",
                "And explain why this place is special to you",
            ],
        },
        "part3": [
            {"id": "esp2_p3_q1", "question": "How can governments balance tourism growth with protecting fragile ecosystems?"},
            {"id": "esp2_p3_q2", "question": "Do you think individuals or corporations bear greater responsibility for reducing pollution?"},
        ],
    },
]
