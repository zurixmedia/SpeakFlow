# Controlled Speech Benchmark Script

Read this original script aloud without saying punctuation. Keep the first pass conversational and the second pass somewhat faster, without straining.

> This morning I planned a short walk, but the weather changed before breakfast. The project is important because the project helps people solve everyday problems. I am ready to review the notes, and I am not worried about small mistakes. Please send the follow-up message when you can, then call me after lunch. We can test a well-known idea, compare the results, and choose a practical next step. The room was quiet for a moment, so I paused and started again. My question is simple: can this local tool hear the words clearly and keep them in order? I think it can, but I want to check the details carefully.

This is 119 words. Record the exact script, approximate duration, processing duration, realtime factor, transcript, substitutions, omissions, additions, repeated-word handling, pause handling, punctuation impact, and whether the browser remained responsive.

## Required passes

1. Natural conversational speed.
2. Somewhat faster, without unsafe speed.
3. Natural pauses between sentences and phrases.
4. Repeat the sentence containing `the project ... the project` and compare both occurrences.

The POC does not manually correct transcripts. Save the raw transcript before evaluating it.
