-- Optional demo data for the shop in SeedData.sql. Run after Review.sql and Comment.sql.
-- This single DO block rolls back all new discussions if any example fails validation.
DO $$
DECLARE
    example RECORD;
    author_id INTEGER;
    reader_id INTEGER;
    new_review_id INTEGER;
    question_id INTEGER;
    answer_id INTEGER;
BEGIN
    -- Product IDs come from SeedData.sql. Each reviewer has a completed purchase.
    FOR example IN
        SELECT * FROM (VALUES
            (1, 'kevinoh', 4,
             'Light enough to take on my morning walk. With iced water the outside gets a bit wet.',
             'sarahlee', 'Does it fit in the side pocket of a small backpack?',
             'Yes, mine fits in the mesh pocket even with the bag full.',
             'Thanks! I was deciding between this one and the 750ml.'),
            (1, 'lisamei', 5,
             'I carry this next to my notebooks on the train. The lid has stayed dry even when the bottle is on its side.',
             'johnsmith', 'Do you have to tighten the lid quite hard?',
             'Just hand tight. I check that the rubber seal is sitting flat after washing it.',
             'That helped. My seal was twisted on one side.'),
            (2, 'janetaylor', 5,
             'Filled it with ice before my first lecture and there were still cubes left after lunch.',
             'lisamei', 'Will regular ice cubes fit through the opening?',
             'Yes, I can drop them straight in from the tray.', NULL),
            (2, 'tomkoh', 3,
             'Good insulation, but it is a tight fit in my car cup holder. I mostly use it at my desk now.',
             'bennylow', 'Thanks for mentioning the width. I need one for the car.',
             NULL, NULL),
            (3, 'gracetan', 4,
             'One refill got me through a long hike. The clip is handy when the bottle is empty.',
             'mikewong', 'How heavy does it feel when full?',
             'I notice the weight on my shoulder, so I keep it in the middle of my pack.',
             'Good idea. I usually carry mine on one side.'),
            (4, 'sarahlee', 4,
             'The slim shape fits my small work bag. I need a refill by lunchtime though.',
             'kevinoh', 'Is the opening big enough for a bottle brush?',
             'A narrow brush reaches the bottom easily.', NULL),
            (5, 'nancylim', 5,
             'The grip stays put during spin class and I can open the straw with one hand.',
             'johnsmith', 'I use mine for cycling too. The flip top is really useful.',
             NULL, NULL),
            (6, 'kevinoh', 4,
             'Fits my cup holder and the sliding lid is easy to use. I keep it upright when carrying coffee.',
             'janetaylor', 'Is the lid easy to clean after a latte?',
             'I rinse it straight away and use a small brush around the slider.', NULL)
        ) AS samples(product_id, author, stars, review_body, reader, first_comment, answer, follow_up)
    LOOP
        SELECT id INTO STRICT author_id FROM public.member WHERE username = example.author;

        -- Skip the entire discussion on a repeat run. Never attach sample replies
        -- to an existing review or undo a member's edits and comment deletions.
        IF EXISTS (SELECT 1 FROM public.review
                   WHERE member_id = author_id AND product_id = example.product_id) THEN
            CONTINUE;
        END IF;

        SELECT id INTO STRICT reader_id FROM public.member WHERE username = example.reader;
        new_review_id := public.create_review(author_id, example.product_id, example.stars, example.review_body);
        question_id := public.create_comment(reader_id, new_review_id, example.first_comment);

        -- Use the IDs returned by the functions so every reply stays on its own thread.
        IF example.answer IS NOT NULL THEN
            answer_id := public.create_comment(author_id, new_review_id, example.answer, question_id);
            IF example.follow_up IS NOT NULL THEN
                PERFORM public.create_comment(reader_id, new_review_id, example.follow_up, answer_id);
            END IF;
        END IF;
    END LOOP;
END;
$$;
