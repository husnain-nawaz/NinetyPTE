# Repository workflow

After completing and verifying repository changes, commit them and push the working branch to GitHub. Pushing `main` triggers the linked Hostinger deployment.

## ApexPanel interface

Use icon-only buttons on mobile when the icon and surrounding context make the action clear. Keep visible labels for primary, sensitive, or ambiguous actions that need text. Give icon-only controls accessible names and comfortable touch targets.

Use `ApexPanel` for the staff workspace name and `/apexpanel` as its direct entry URL in navigation and sign-in links.

## ApexPanel loading states

Keep static controls and usable results visible during requests. Reserve space for fetched counts and use inline shimmer placeholders while they load. Use shimmer rows inside tables with missing results. Keep Power SEO and the Puck SEO sidebar's count presentation as it is. Show empty states after the request completes.

## PTE Core question workflow

Focus new question and resource work on PTE Core. Use the existing PTE Academic question bank as the source for shared content.

Treat new practice links supplied for this work as Core and verify the source site's selected track before collecting questions.

Before adding a Core question, check for an Academic equivalent. Verify that the question type, prompt, any associated media or passage, and response and scoring requirements match. For confirmed matches, use **Link to PTE Core** on the existing Academic question in ApexPanel. If a match is uncertain, resolve it before inheriting or creating a Core entry for that question.

Require confirmation in a modal before Question Bank actions that change saved questions, practice availability, or stored media. This includes linking, unlinking, saving, publishing, unpublishing, deleting, restoring, permanent removal, uploading, and generating audio.

For one-off imports, reuse the existing Question Bank workflow and verify the saved results. Keep temporary import tools out of the dashboard interface.

Keep Link and Delete visible as restricted actions for linked questions on both tracks. Use the confirmed Core unlink action before deleting a question that appears in both tracks.
