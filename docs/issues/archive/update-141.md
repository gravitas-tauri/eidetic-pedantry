---
update: #141
base: 86a57263080fe5ab179b59b3da9751f4d2f1e5c050b41164d0ac19b92b2ac10c
title: Set 'Word (optional)' fields on a Note based on linked Lexeme
labels: 
phase: 
depends-on: 
---

If a Note is linked to a Lexeme that provides Part of speech, Gender and number, set these on the Note.

Do these fields need to be made into more generic feature tags?

Info could come from the entry (eg. (m.pl) in bulk import) or the linked lexeme.  How do we manage conflicts/overrides?

does the model have specific key/value for these, or generic 'tags' with just a value, where the type of the tag is inferred from the value (eg. pl => number; m => masculine).  Are these language specific?

