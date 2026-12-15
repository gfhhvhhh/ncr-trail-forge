# Ncr Trail Forge

PROJECT: Professional MRPL-GRPL NCR PDF Builder



Build a complete, professional, responsive web application called MRPL-GRPL NCR PDF Builder.



This is not a normal PDF form generator. It must work as a dynamic NCR (Non-Conformance Report) management and PDF generation system based on the attached reference documents.



1. FIRST: STUDY THE REFERENCE FILES



Before writing code, carefully inspect all attached files:



- NCR 6.docx

- NCR 8.pdf

- NCR 9.pdf

- NCR 10.pdf



Study their:



- Exact page dimensions and margins.

- MRPL GRPL logo and header.

- Document number, issue, revision and date placement.

- Table layouts, borders, font sizes and spacing.

- Risk-level formatting.

- Deviation Disposition checkboxes and yellow highlights.

- Signature table.

- Photograph section and image dimensions.

- Footer and proprietary information.



Use these files as the actual design reference.



The generated PDF must look as close as possible to the original reference PDF. Do not create a generic modern PDF layout or redesign the company document.



2. DASHBOARD



Create a professional dashboard with:



- Create New NCR

- Add New Project

- All NCR Records

- Search NCR

- Edit Existing NCR

- Duplicate Existing NCR

- Export PDF

- Delete Record



Show saved NCR records in a table with:



- Document Number

- NC Number

- Project Name

- Work Activity

- NC Date

- Risk Level

- Created Date

- Actions



Provide search, sorting and filtering.



3. CREATE NEW NCR — FIRST STEP



When the user clicks Create New NCR, open a guided multi-step form.



First ask for:



Document Information



Document Number:



Use this default format:



MRPL-GRPL-QMS-NCR-008



The prefix must remain editable:



MRPL-GRPL-QMS-NCR-



The final numeric sequence must be editable.



Examples:



- MRPL-GRPL-QMS-NCR-008

- MRPL-GRPL-QMS-NCR-009

- MRPL-GRPL-QMS-NCR-010



Allow the user to:



- Enter the starting number manually.

- Select the last used number.

- Generate multiple sequential NCR documents.

- Change the final number before exporting.

- Create any number of NCRs.



If the user selects Generate Multiple, ask for the starting and ending numbers.



Example: Start 008, End 020 = generate 13 NCR documents.



Never overwrite an existing document number without confirmation.



Important: Keep Document Number and NC Number as two separate fields. Do not automatically assume they are identical.



Project Information



Project Name:

Default: Garuda & Macha 124.2 MW Solar Project



Location:

Default: Gulyam Site



Both must be editable.



Add an Add New option to create and save additional project names and locations.



Previously saved projects should appear in searchable dropdowns.



4. NCR INFORMATION FORM



Create the following fields:



1. NC No

2. NC Date

3. Work Activity

4. Contractor / Vendor Details

5. Risk Level



Risk Level must have three selectable options:



- LOW (L)

- MEDIUM (M)

- HIGH (H)



Highlight the selected risk level in the generated PDF using appropriate text formatting matching the reference.



NC No must support both:



- Manual typing.

- Selecting previously used NC numbers.



NC Date must have a date picker and manual entry option.



5. NON-CONFORMITY DETAILS



Create a dedicated section with the following fields.



Drawing Number



Label: DRAW No



Example:

WRTL-2607-ELE-LAY-13C



Allow:



- Manual entry.

- Selecting previously saved drawing numbers.

- Searching previous records.

- Adding a new drawing number.



Location



Example:

Block no.-01



Allow manual typing, saved dropdown suggestions and Add New.



Affected Locations



Provide separate fields:



- ROW No.

- Table No.

- Column Post No.



All fields must support manual typing, searchable dropdown selection and Add New.



Allow multiple ROW numbers.



Example:

ROW no.-55,56,57

Table no.-19

Column post no.-8



Do not force users to fill optional fields.



Non-Conformity Problems



Create a dynamic problem-entry section.



The user should be able to add unlimited problem descriptions.



Example:



1. Column damage along with cap and column post.

2. 3 pile caps were fully damaged.

3. Additional damage description.

4. Additional observation.



Provide:



- Add Problem button.

- Remove Problem button.

- Drag-and-drop reordering.

- Automatic numbering.



In the final PDF, display the problems in the same non-conformity details area as the reference document.



Include the standard corrective action instruction:



"Submit a corrective action plan and rectify all identified defects in accordance with the approved drawings."



Allow editing this instruction.



6. DEVIATION DISPOSITION



Create selectable checkbox options:



1. Use As-Is (With Approved Deviation)

2. Modify (Rework)

3. Hold / Reject & Return

4. Scrap

5. Others (Specify)



Allow selecting the required option.



If Others is selected, show a text field.



In the generated PDF:



- Display a checkbox for each option.

- Put a tick on selected options.

- Apply the yellow highlight to the selected option, matching the reference PDF.

- Keep all unselected options without highlights.



7. NCR RAISED BY



Fields:



- NC Raised By

- Department

- NCR Status



Default values from references:



NC Raised By: Ravi Prakash singh



Department: projects



NCR Status: OPEN



Allow manual editing and saving these values for reuse.



8. ACTION TAKEN BY WRTL DETAILS



Create the next section:



Action Taken by WRTL Details



WRTL Corrective Action Taken



Create an editable table with:



- Action Item

- Timelines

- Remarks



Allow unlimited rows.



WRTL Root Cause Analysis and Prevent Inadvertent to Avoid Future Occurrence



Create another editable table with:



- Action Items

- Timelines

- Remarks



Allow unlimited rows.



Match the original table structure, blue/light header shading and borders from the DOCX/PDF reference.



9. SIGNATURE & STAMP SECTION



Recreate the original signature table with these columns:



- Details

- Vendor / Contractor

- WRTL – QA

- WRTL – Project

- MRPL – QA

- MRPL – Project



Rows:



- Signature & Stamp

- Name

- Designation

- Date



Allow manual entry of names, designations and dates.



Keep signature areas empty unless the user supplies signature images.



Preserve the original table proportions.



10. NON-CONFORMITY PHOTOGRAPHS



This is a very important feature.



Create a photo upload section supporting unlimited image uploads.



Allow:



- Upload multiple photos.

- Drag and drop images.

- Preview uploaded images.

- Remove images.

- Reorder images.

- Add a separate caption/description for every image.



PDF Photo Layout



The reference PDF has a NON-CONFORMITY PHOTOGRAPHS section with two large side-by-side bordered boxes.



Recreate this layout.



Rules:



1 image:



- Place it neatly inside one photo box.



2 images:



- Place one in the left box and one in the right box.



3 images:



- Place two images in one box and one in the other.



4 images:



- Place two images in each box.



6 images:



- Place three images in each box.



Continue this automatic arrangement for additional images.



Image handling:



- Automatically crop and fit images inside the available box.

- Maintain image aspect ratio wherever possible.

- Use consistent image dimensions and spacing.

- Avoid stretching, distortion or unwanted white gaps.

- Allow the user to choose Fit or Crop for individual images.

- Keep image captions beneath their corresponding boxes.

- Use clear, high-quality images.



IMPORTANT PAGE RULE:



Do not create an additional photograph-only page.



Keep all uploaded photographs inside the original two photograph boxes on the designated photo page.



When many images are uploaded, intelligently resize and arrange them inside these boxes. Maintain readability and prevent overlap.



Do not silently discard images. If the uploaded images cannot fit while maintaining readable quality, show a warning and ask the user to reduce the number or use smaller thumbnails.



11. SAVED DATA AND SMART SEARCH



Implement persistent storage.



Remember previously entered:



- Project Names

- Project Locations

- Drawing Numbers

- ROW Numbers

- Table Numbers

- Column Post Numbers

- NC Raised By names

- Contractors

- Departments

- Work Activities

- NC Numbers



When creating a new NCR, show saved values in searchable dropdowns.



Example:



The user previously created NCR 008, 009 and 010.



When creating NCR 011, searching for a drawing number should show the drawing numbers used in previous NCR records.



When selecting an old NCR, allow the user to:



- View its complete information.

- Edit it.

- Duplicate it.

- Reuse selected information in a new NCR.



Use autocomplete with both manual typing and selection.



Provide Add New wherever appropriate.



Never replace manually entered values with saved suggestions automatically.



12. LIVE PDF PREVIEW



Create a live PDF preview panel.



As the user fills out the form:



- Update the PDF preview.

- Show the actual page layout.

- Display selected checkboxes.

- Display risk-level formatting.

- Display photos and captions.

- Display the document number and dates.



Allow the user to navigate between PDF pages before exporting.



Provide a final validation screen to check missing or incorrect information.



13. PDF GENERATION



Add a prominent Generate PDF button.



On clicking:



1. Validate the entered information.

2. Generate the PDF using the exact NCR template structure.

3. Preserve the MRPL GRPL logo and header.

4. Preserve document number, issue and revision information.

5. Preserve table borders and alignments.

6. Preserve selected checkboxes and yellow highlights.

7. Insert uploaded images in the designated photograph boxes.

8. Preserve footer and proprietary information.

9. Generate a high-quality printable PDF.



Provide:



- Download PDF

- Preview PDF

- Save NCR

- Print PDF

- Edit and regenerate



The generated PDF must have a clean professional appearance, with no overlapping text, missing images or broken tables.



Use the reference document's actual layout rather than generating a completely new design.



14. MULTIPLE NCR GENERATION



Allow users to create multiple NCR documents in one session.



Example:



Starting Document Number: 008

Ending Document Number: 010



Generate:



- NCR 008

- NCR 009

- NCR 010



Each document must have its own independent NC information, problems, risk level, dates, location and photographs.



Allow copying common project information into all documents.



Never copy the previous NCR's problems or photos unless the user explicitly selects that option.



Provide individual PDF downloads and an option to download all generated PDFs as a ZIP file.



15. EDITING AND DATA SAFETY



- Autosave form progress.

- Save completed NCR records.

- Allow reopening drafts.

- Allow editing previously generated NCRs.

- Maintain a record history.

- Confirm before deleting records.

- Avoid duplicate document numbers.

- Keep data persistent after browser refresh.

- Provide JSON or database backup and restore.



16. DESIGN AND USER EXPERIENCE



Create a professional industrial/QMS-style dashboard.



Use:



- Clean white and light-grey interface.

- Professional navy/blue accents.

- Clear form labels.

- Proper spacing.

- Responsive layout for desktop, tablet and mobile.

- Step-by-step form navigation.

- Progress indicator.

- Searchable dropdowns.

- Dynamic Add New buttons.

- Clear validation messages.



The website UI can be modern, but the exported PDF must retain the original corporate NCR design.



17. TECHNICAL REQUIREMENTS



Build a fully functional application, not just a static UI prototype.



Suggested stack:



- Next.js

- React

- TypeScript

- Tailwind CSS

- Node.js

- Database: SQLite for local deployment or PostgreSQL for production.

- PDF generation: PDFKit, pdf-lib or another suitable library.

- Image processing: Sharp.

- PDF preview: PDF.js.



Choose a reliable PDF generation method that supports precise positioning, tables, embedded images, fonts and page layout.



Keep the original template assets, including the logo, in a reusable template directory.



Separate the application into:



- Dashboard

- NCR Form

- Saved Records

- PDF Template Engine

- Image Processing

- Database

- PDF Export



18. FINAL ACCEPTANCE TEST



Before declaring the project complete, test the following:



1. Create NCR 008.

2. Create NCR 009.

3. Create NCR 010.

4. Confirm document numbering.

5. Confirm NC numbers are independent.

6. Select HIGH, MEDIUM and LOW risk levels.

7. Add multiple ROW numbers.

8. Add multiple problem descriptions.

9. Select different deviation options.

10. Upload 1, 2, 3, 4 and 6 photographs.

11. Confirm photos remain inside the two photograph boxes.

12. Save and reopen previous NCR records.

13. Search old drawing numbers and locations.

14. Edit and regenerate an existing NCR.

15. Generate and download the final PDFs.

16. Compare the generated PDF visually against the supplied reference files.



Do not mark the project complete until the PDF layout, data persistence, image arrangement and export functionality have been tested.



MOST IMPORTANT: The main goal is to reproduce the attached MRPL-GRPL NCR document accurately while making all important fields editable, searchable, reusable and dynamically configurable. Build the complete working application end-to-end.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/238f00af-b47e-42ae-98c4-862804f6dd47).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
