# I-Sharp Academy

## Application User Guide & Client Demo Manual

---

## Introduction

**I-Sharp Academy** is an online learning and computer-based testing (CBT) platform designed for NEET exam preparation. It provides two dedicated portals:

1. **Admin Portal (`/administration` → `/admin`):** Used by academy administrators to manage internal and external students, maintain the bilingual (Tamil + English) Question Bank, organize Test Categories and NEET-pattern Mock Tests, configure the Public Demo Test, follow up on Demo Leads, review student results and rankings, and monitor activity through Audit Logs.
2. **Student Portal (`/login` → `/dashboard/student`):** Used by enrolled students to view their academic overview, browse practice questions, attend timed computer-based Mock Tests, and review detailed scorecards with step-by-step solutions.

In addition, prospective students can try a **Public Demo Test (`/demo-test`)** directly from the home or login page after verifying their mobile number.

---

## Table of Contents

1. [Application Access & Login Credentials](#1-application-access--login-credentials)
2. [Admin Portal – Complete User Guide](#2-admin-portal--complete-user-guide)
   - [2.1 Overview (Admin Dashboard)](#21-overview-admin-dashboard)
   - [2.2 Student Management (Internal & External)](#22-student-management-internal--external)
   - [2.3 Course, Batch, Subject & Chapter Management](#23-course-batch-subject--chapter-management)
   - [2.4 Question Bank](#24-question-bank)
   - [2.5 Test Categories](#25-test-categories)
   - [2.6 Test Creation & Management](#26-test-creation--management)
   - [2.7 Demo Test & Lead Management](#27-demo-test--lead-management)
   - [2.8 Results & Analytics](#28-results--analytics)
   - [2.9 Roles & Permissions](#29-roles--permissions)
   - [2.10 Settings](#210-settings)
   - [2.11 Audit Logs](#211-audit-logs)
3. [Student Portal – Complete User Guide](#3-student-portal--complete-user-guide)
   - [3.1 Student Login & Registration](#31-student-login--registration)
   - [3.2 Student Dashboard](#32-student-dashboard)
   - [3.3 Accessing Tests](#33-accessing-tests)
   - [3.4 Attending an Examination](#34-attending-an-examination)
   - [3.5 Results & Performance](#35-results--performance)
   - [3.6 Profile & Account Management](#36-profile--account-management)
4. [Public Demo Test Workflow](#4-public-demo-test-workflow)
5. [Complete End-to-End Client Demo](#5-complete-end-to-end-client-demo)
6. [Frequently Asked Questions (FAQ)](#6-frequently-asked-questions-faq)

---

## 1. Application Access & Login Credentials

### 1.1 Demo Login Credentials Table

> **Important Note:** Dedicated demo accounts are not pre-loaded in the default application setup. Before conducting a live client demonstration, the academy setup team must create dedicated demo accounts for the Administrator, Internal Student, and External Student roles in an isolated demo environment.

| Account Type | Login Page URL | Username / Email Address | Demo Password | Login Instructions |
| :--- | :--- | :--- | :--- | :--- |
| **Administrator** | `/administration` | *To be created for demo* | *To be created for demo* | Open `/administration`, enter the official academy email and security passcode, and click **Sign In to Administration**. |
| **Internal Student** | `/login` | *To be created for demo* (must be added to Internal Student roster first) | *To be created for demo* | Register at `/register` (or use **Continue with Google**) with the email added by the Admin, then sign in at `/login` using **Sign In to LMS**. |
| **External Student** | `/login` | *To be created for demo* (any email not on the Internal roster) | *To be created for demo* | Register at `/register` (or use **Continue with Google**), sign in at `/login`, and ask the Admin to activate Paid access in **Students**. |

### 1.2 Visual Overview of Public Entry Pages

![Figure 1: I-Sharp Academy Landing Page](docs/screenshots/01-landing-page.png)
*Figure 1: Public landing page (`/`) featuring the **Sign In** button in the top navigation bar and quick access links.*

![Figure 2: I-Sharp Academy Access Portal](docs/screenshots/02-access-portal.png)
*Figure 2: Academy Access Portal section (`/#academy`) providing direct entry cards for **Student LMS Portal**, **Create Student Account**, **Administration**, and **Attend Free Demo Test**.*

### 1.3 How to Open the Login Page & Sign In

1. Open the application home page (`/`) and click **Sign In** in the top-right header, or scroll to the **Academy Access Portal** section (`/#academy`).
2. **For Students:** Click **Student LMS Portal** (or go directly to `/login`).
   - Enter your **Email address** and **Password**, then click **Sign In to LMS**.
   - Alternatively, click **Continue with Google** to sign in with your Google account.
3. **For Administrators:** Click **Administration** (or go directly to `/administration`).
   - Enter your **Administrator Email** and **Security Passcode**, then click **Sign In to Administration**. (Google Sign-In is not used on the Administration login page.)

![Figure 3: Student LMS Portal Login Page](docs/screenshots/03-student-login.png)
*Figure 3: Student LMS Portal login page (`/login`) with Email/Password sign-in, **Continue with Google**, **Forgot password?**, and the **Attend Free Demo Test** card.*

![Figure 4: Administration Portal Login Page](docs/screenshots/05-admin-login.png)
*Figure 4: Restricted Administration login page (`/administration`) for academy staff.*

### 1.4 What Happens After Successful Login

- **Administrator:** Redirected to the Admin Control Center (`/admin`).
- **Internal Student:** Automatically matched against the academy's internal student list and redirected directly to the **Student Portal** (`/dashboard/student`).
- **External Student (Unpaid / Pending):** Redirected to the **Access Plans** page (`/plans`), which displays helpline contact details (`+91 98948 50370` / `isharpacademy@gmail.com`) until an administrator activates their paid access. Once activated, the page automatically redirects to `/dashboard/student`.
- **External Student (Paid & Active):** Redirected directly to the **Student Portal** (`/dashboard/student`).

### 1.5 How to Log Out

- **In the Admin Portal:** Click **Sign out securely** at the bottom of the left sidebar or inside the **Admin** account menu in the top-right header. In the confirmation dialog (**Sign out of Admin Console?**), click **Yes, Log Out**.
- **In the Student Portal:** Click your profile menu in the top-right header, select **Sign Out**, and click **Yes, Log Out** in the confirmation dialog (**Sign out of Student Portal?**).

### 1.6 Password Recovery

- On the Student Login page (`/login`), clicking **Forgot password?** sends a password reset email to the entered email address. However, the in-app password update screen to complete the reset is not yet available.
- On the Administration Login page (`/administration`), self-service password recovery is not available; administrators should contact the IT Desk helpline (`+91 98948 50370`) for assistance.

---

## 2. Admin Portal – Complete User Guide

The Admin Portal is organized into two navigation groups in the left sidebar:

- **Platform Operations:** Overview, Students, Courses, Question Bank, Test Series, Results & Analytics
- **System Configuration:** Roles & Permissions, Settings, Audit Logs

The top header (**I-SHARP Control Center**) also provides a **Notifications** bell showing pending student verifications and an **Admin** account menu with quick links to Overview, Student management, Course management, and Sign out.

---

### 2.1 Overview (Admin Dashboard)

**Purpose:** Provides a real-time summary of student registrations, pending verifications, active courses, platform access rates, and quick shortcuts to common administrative tasks.

**Navigation:** Left Sidebar → **Platform Operations** → **Overview** (default landing page after signing in at `/administration`).

**How to Use:**
1. Sign in to the Admin Portal to view the **Overview** screen automatically.
2. Review the four top summary cards:
   - **Total students:** Total number of registered student accounts and how many are currently active.
   - **Pending verifications:** Count of student records awaiting review (shows **Requires review** if greater than 0, or **All verified** if clear).
   - **Active courses:** Number of active courses and total subjects available.
   - **Platform access:** Percentage and ratio of active accounts across the platform.
3. Check the **Recent student access activity** panel to see the latest 5 student access updates, including each student's name, Student ID, date, and status badge.
4. Use the **Quick controls** panel on the right to jump directly to:
   - **Review student IDs** (opens Students)
   - **Manage accounts** (opens Students)
   - **Manage curriculum** (opens Courses)

**Available Actions:**
- View live counts and recent student activity.
- Click **View queue** or any **Quick controls** card to navigate directly to Student or Course management.

**Expected Result:** Administrators immediately understand academy enrollment health and can act on pending student access without searching through menus.

---

### 2.2 Student Management (Internal & External)

**Purpose:** Allows administrators to register internal academy students, manage external self-registered students, control paid access, convert external students to internal status, and suspend or activate accounts.

**Navigation:** Left Sidebar → **Platform Operations** → **Students** (shows an amber badge when verifications are pending).

#### A. Internal Students

**What an Internal Student Means:** An enrolled I-Sharp Academy student whose email address is pre-approved by an administrator on the internal roster. Internal students receive free institutional access (`INTERNAL · FREE`) as soon as they create their account or sign in with that exact email.

**Who Can Create an Account:** Only an Administrator can add an internal student to the approved list.

**How to Use (Step-by-Step):**
1. Open **Students** from the left sidebar.
2. Click **Add internal student**.
3. Enter the required fields:
   - **Student name \*** (2–150 characters)
   - **Login email \*** (the exact email address the student will use to sign up or sign in)
4. Save the record. The system automatically generates an internal **Student ID**.
5. **How Login Credentials Work:** Administrators do not set a password for internal students. Instead, share the login URL (`/register` or `/login`) with the student and instruct them to register or sign in with Google using that exact email address.
6. **Course, Batch, or Test Access:** Once the internal student signs in, they automatically gain access to all active courses and all **Active** published tests in the Student Portal. (There is no separate per-student course, batch, or test assignment.)
7. **Managing Existing Internal Students:**
   - Click **Edit** to update the student's name (note: once a student has linked their account by signing in, their login email cannot be edited—you must delete and re-add the record if the email changes).
   - Click **Details** (available for linked accounts) to view the **Student Identity** dialog with the current Student ID and full ID history.
   - Click **Delete** to remove the student from the internal roster. Confirm **Remove Internal Student?**—if the student already has an account, they are automatically downgraded to `EXTERNAL` with `PENDING` payment status.

**Example:**
- Admin clicks **Add internal student**, enters `Ananya Krishnan` and `ananya.k@example.com`, and saves.
- Ananya opens `/register`, enters `ananya.k@example.com` and creates an 8+ character password (or clicks **Continue with Google**), verifies her email if prompted, and signs in at `/login`.
- The system recognizes her email, marks her as `INTERNAL · FREE`, and opens her Student Dashboard immediately.

#### B. External Students

**What an External Student Means:** Any learner who registers on `/register` (or signs in with Google at `/login`) using an email address that is **not** on the internal student roster. External students are classified as `EXTERNAL · PAID` with a `PENDING` payment status until an administrator grants access.

**How to Use (Step-by-Step):**
1. **Student Registration:** The external student visits `/register`, enters their **Email address**, **Create password** (minimum 8 characters), and **Confirm password**, and clicks **Create my student account** (or uses **Continue with Google**).
2. **Pending State:** When they sign in at `/login`, they are directed to `/plans` until an administrator activates their access.
3. **Administrator Approval & Access Control:**
   - Open **Students** and filter by **External** (or search by name/Student ID).
   - Click **Access** on the student's row to open **Manage Student Access**.
   - Set **Payment status** to **Paid** (other options: `Pending`, `Expired`, `Cancelled`).
   - Optionally pick a **Paid access expiry** date.
   - Enter a **Reason \*** and save.
4. **Other Management Actions:**
   - **Details:** View current Student ID and ID history.
   - **Convert:** Click **Convert**, enter a **Conversion reason \*** (3–500 characters), and confirm **Convert external student?** to upgrade the student to `INTERNAL · FREE` with a new internal Student ID.
   - **Suspend / Activate:** Temporarily disable or re-enable the student's login access.

**Example:**
- `Rahul Verma` registers at `/register` with `rahul.verma@example.com`. When he signs in, he sees the **Access Plans** page (`/plans`).
- After Rahul completes fee payment offline, the Admin opens **Students** → **External**, clicks **Access** next to Rahul's name, selects **Paid**, sets the expiry date, enters `"Fee receipt #1042 verified"`, and saves.
- Rahul's `/plans` page automatically redirects him to the Student Dashboard.

#### C. Internal vs. External Students Comparison

| Feature | Internal Student | External Student |
| :--- | :--- | :--- |
| **Account Creation** | Admin adds name & email to Internal roster first; student completes signup/login. | Student self-registers at `/register` or signs in with Google at `/login`. |
| **Registration Process** | Automatic match to Internal roster upon signup/login. | Automatic creation as `EXTERNAL · PAID` with `PENDING` payment status. |
| **Login Method** | Email + Password or Google Sign-In at `/login`. | Email + Password or Google Sign-In at `/login`. |
| **Course / Batch Access** | Automatic access to all active courses upon login (no batch assignment). | Access to active courses only after Admin sets Payment status to **Paid**. |
| **Test Access** | Immediate free access to all Active published tests. | Access to Active published tests only while Payment status is **Paid** and not expired. |
| **Administrator Control** | Edit name, view Details/ID history, or Delete from internal roster. | Manage Access (Payment status & expiry), Convert to Internal, Suspend/Activate, view Details. |
| **Approval Requirements** | Pre-approved via Internal roster email match. | Requires Admin to set Payment status to **Paid** (online checkout is not available). |
| **Available Features** | Full Student Portal (Overview, Question Bank, Mock Tests, Curriculum & Syllabus, Learning Activity). | Full Student Portal once Payment status is **Paid**; otherwise restricted to `/plans`. |

---

### 2.3 Course, Batch, Subject & Chapter Management

**Purpose:** Displays the active course workspace and provides a curriculum planner for organizing Subjects, Chapters, and Topics.

**Navigation:** Left Sidebar → **Platform Operations** → **Courses**.

> **Important Current Limitations:**
> - **Batch Management** is not available in the current application.
> - **Course Creation, Editing, and Deletion** are not available in the Admin UI; administrators can only switch between pre-existing courses (such as NEET) using the header dropdown.
> - **Subject, Chapter, and Topic Management** in the **Courses** section currently saves changes **only in the local browser** as a planning workspace. These entries do not sync to the **Question Bank** or **Test Series** modules.

**How to Use (Subject, Chapter & Topic Planner):**
1. Open **Courses** from the left sidebar.
2. **Manage Subjects (Left Panel – Subjects / Curriculum):**
   - Click **Add Subject**, enter **Subject Name \***, **Subject Code \*** (auto-capitalized), and optional **Description / Notes**, then save.
   - Use the row controls to **Edit**, **Reorder** (Up/Down), or **Delete** a subject.
3. **Manage Chapters (Right Panel):**
   - Select a subject on the left to view its chapters.
   - Click **Add Chapter**, enter **# Pos \*** (position number), **Chapter Title \***, optional **Curriculum Notes / Scope**, and toggle **Chapter Status** (Active/Inactive).
   - Use the search box, status filter (**ALL**, **ACTIVE**, **INACTIVE**), or **Export CSV** button to manage the chapter list.
   - Click **Topics** on any chapter row to add, edit, reorder, or delete topics inside that chapter.

**Available Actions:** Switch courses, add/edit/reorder/delete subjects, chapters, and topics in the local planner, and export chapters to CSV.

**Expected Result:** Administrators can organize and export a structured syllabus outline for planning purposes.

---

### 2.4 Question Bank

**Purpose:** Central repository for creating, organizing, importing, exporting, and deduplicating bilingual (Tamil + English) NEET questions across Physics, Chemistry, and Biology.

**Navigation:** Left Sidebar → **Platform Operations** → **Question Bank**.

**How to Use:**
1. **View, Search & Filter Questions:**
   - Select a subject tab: **Physics**, **Chemistry**, or **Biology**.
   - Use the search bar (`Search <subject> by ID, text or Tamil…`) or filter by **All Chapters**, **All Difficulties** (`Easy`, `Medium`, `Hard`), or **All Question Types** (`Single Correct MCQ`, `Multiple Correct MCQ`, `Numerical Questions`).
   - Switch display language (**தமிழ் + English**, **தமிழ்**, or **English**), toggle list/grid layout, and choose items per page (`10`, `20`, `50`, `100`).
2. **Add a Question Manually:**
   - Click **Add Question** to open the **Assessment editor**.
   - Verify **Course** (`NEET`) and **Subject** (set by the active tab), enter **Chapter (exact)**, and choose **Type** (`Single Correct`, `Multiple Correct`, or `Numerical`) and **Difficulty** (`Easy`, `Medium`, `Hard`).
   - Enter the question in **கேள்வி — தமிழ்** (Tamil) and/or **Question — English**, and optionally upload a **Question diagram** image.
   - For MCQ types, configure the 4 **Answer options** (mark the correct option(s), enter Tamil/English text, and optionally upload option images). For Numerical type, enter the **Numerical answer**.
   - Enter explanations in **தீர்வு — தமிழ்** (Tamil) and/or **Solution — English**, optionally upload a **Solution image**, and add a **Source / reference**.
   - Save the question.
3. **Edit, Preview, Duplicate, or Delete Questions:**
   - On any question card, click **Preview**, **Duplicate**, **Edit**, or **Delete**.
   - Use **Select Page** or **Select all X questions** to open the bulk toolbar for **Export Selected** or **Delete Selected**.
4. **Import Questions from Excel (`.xlsx`):**
   - Click **Template** in the header to download the sample Excel template.
   - Click **Import Excel**, drag and drop or select your `.xlsx` file (maximum 25 MB, up to 500 rows, up to 100 JPG/PNG images). *(CSV and JSON imports are not supported.)*
   - Review the import summary (**Total rows**, **Uploaded**, **File Duplicates**, **DB Duplicates**, **Conflicts / Errors**).
   - If any rows fail, click **Download X failed rows** to get an error workbook, fix the rows, and click **Re-upload corrected rows**.
5. **Duplicate Handling:**
   - During Excel import, questions with matching existing External IDs are automatically skipped without overwriting.
   - In the Question Bank list, a duplicate banner appears if identical question copies exist in the active subject, offering **Filter Duplicates** and **Clean X Duplicates**.

**Example (Adding a Question):**
1. Click the **Physics** tab and click **Add Question**.
2. Enter Chapter: `Electrostatics`, Type: `Single Correct`, Difficulty: `Medium`.
3. Enter the English and Tamil question stems, fill in Options A–D, mark Option B as correct, add the solution explanation, and save.
4. The question immediately appears in the Physics Question Bank and is ready for use in Test Series.

---

### 2.5 Test Categories

**Purpose:** Groups assessment tests into logical folders (for example, *Class 11*, *Full Syllabus*, or *Mock Tests*) for easier management and student filtering.

**Navigation:** Left Sidebar → **Platform Operations** → **Test Series** → **Tests by Category** tab (right-side **Categories** panel).

**How to Use:**
1. **Create a Category:** Click **Add** in the **Categories** panel, enter the **Category Name**, and click **Save**. The new category is automatically selected.
2. **Rename a Category:** Click the pencil icon next to a category, update the name in **Rename Category**, and save. (All existing tests and student history are preserved.)
3. **Delete a Category:** Click the trash icon next to a category:
   - If the category has **0 tests**, confirm **Delete Category**.
   - If the category has **1 or more tests**, select another category under **Move tests to category** and click **Move Tests & Delete**. (At least one other category must exist first.)
4. **Select a Category:** Click any category in the panel to view its tests in the main table.

**Expected Result:** Tests are neatly organized by category, and students can filter Mock Tests by these same categories in the Student Portal.

---

### 2.6 Test Creation & Management

**Purpose:** Enables administrators to create, configure, preview, print, activate, and manage NEET-style computer-based tests.

**Navigation:** Left Sidebar → **Platform Operations** → **Test Series** (or **Tests**) → **Tests by Category** tab.

**How to Use (Live Test Editor):**
1. Select a category in the **Categories** panel and click **Create Test** (or click the 3-dot menu → **Edit Test** on an existing test).
2. **Tab 1 – Test Details:**
   - Enter **Test Name \***, verify **Category**, and optionally add a **Description**.
   - Check **Active (Available to students)** when ready to publish (note: a test can only be saved as Active when all configured questions are assigned).
   - Under **Exam Pattern**, choose **Use Default NEET Pattern** (180 questions, 180 minutes, +4 / -1 / 0) or leave unchecked for custom configuration.
   - Choose **Question Selection Mode**: **Automatic Selection** or **Manual Selection**.
3. **Tab 2 – Subjects & Chapters:** *(Locked when Default NEET Pattern is enabled or when students have already attempted the test.)*
   - Check each subject to include (**Physics**, **Chemistry**, **Botany**, **Zoology**, etc.) and set its question count.
   - Choose **All Chapters** or **Selected Chapters**. Click **Chapters** to expand, search chapters, select specific chapters, and choose **Auto Distribute** or **Manual Counts** per chapter.
4. **Tab 3 – Questions:**
   - **Automatic Mode:** Click **Generate Questions** (or **Regenerate Questions**) to auto-fill questions matching your subject/chapter rules. If the Question Bank lacks enough questions, an **Insufficient Questions** breakdown is shown.
   - **Manual Mode:** Use the Question Bank picker on the right to search, filter by Subject/Chapter/Difficulty, preview, and click **Add** (or **Select Page**).
   - On any assigned question, click the eye icon to **Preview question**, **Replace** to swap it, or the trash icon to **Remove** it.
5. **Tab 4 – Settings:**
   - **Duration:** Keep **Automatically Calculate Duration** checked (calculates 1 minute per question) or uncheck to enter a custom duration in minutes.
   - **Marking Scheme:** Configure **Correct (+)** marks, **Incorrect (-)** penalty, and **Enable negative marking** (Unanswered is fixed at `0`).
   - **Delivery & Scheduling:** Toggle **Shuffle question order per student**, set **Max Attempts** (1–10), and optionally click **Set Optional Availability Window** to set **Available From** and **Available Until** dates/times.
6. **Save, Preview & Manage:**
   - Save the test. From the tests table 3-dot menu, you can **Edit Test**, **Rename**, **Preview** (view/print Question Paper or Answer Key in Bilingual, English, or Tamil), **Activate / Deactivate**, or **Delete** (tests with existing student attempts cannot be deleted and must be deactivated instead).
   - *Note:* If a test already has student attempts, its questions, duration, and marking scheme are locked. Test duplication is not currently available from the UI.

**Example (Creating & Publishing a 30-Question Mini Test):**
1. Select the *Mock Tests* category and click **Create Test**.
2. Name it `Physics & Chemistry Mini Mock 01`, leave **Use Default NEET Pattern** unchecked, and select **Automatic Selection**.
3. On **Subjects & Chapters**, check **Physics** (15 questions, All Chapters) and **Chemistry** (15 questions, All Chapters).
4. On **Questions**, click **Generate Questions** to fill all 30/30 questions.
5. On **Settings**, keep **Automatically Calculate Duration** checked (sets 30 minutes) and verify `+4` / `-1` marking.
6. Return to **Test Details**, check **Active (Available to students)**, and save. Active Internal Students and Paid External Students can now see and start the test in their **Mock Tests** tab.

---

### 2.7 Demo Test & Lead Management

**Purpose:** Allows administrators to enable/configure the Public Demo Test and track prospective student phone numbers and follow-ups.

**Navigation:** Left Sidebar → **Platform Operations** → **Test Series** → **Login Demo Control** tab. (Includes a **View Demo Page** shortcut to `/demo-test`.)

#### A. Demo Test Settings (`Settings` sub-tab)

**How to Use:**
1. Open **Login Demo Control** → **Settings**.
2. Check or uncheck **Enable Public Demo Test** to turn public access on or off.
3. Under **Question Count & Duration Options**, configure 1 to 8 test length options (e.g., *Quick Sprint* 9 Qs / 20 mins, *Standard Demo* 15 Qs / 20 mins, *Mini Mock* 30 Qs / 40 mins). Click **Add Option** to add presets, **Set Default** to choose the default option, or the trash icon to remove an option.
4. Review the **Randomization & Non-Repeat Engine Active** card (automatically shuffles questions/options per attempt, prevents repeat questions for the same visitor, and balances Physics, Chemistry, and Biology).
5. Click **Save Settings**.

> **Important Note on OTP Verification:** In testing/demo mode, OTP verification uses a **simulated OTP** (default `123456`) rather than a live SMS gateway. Live SMS OTP delivery (such as Twilio or MSG91) is not yet connected in the current application.

#### B. Demo Leads (`Demo Leads` sub-tab)

**How to Use:**
1. Open **Login Demo Control** → **Demo Leads**.
2. Review the 4 summary cards: **Total Leads**, **Today's Leads**, **Completed Tests**, and **Pending Follow-up**.
3. Filter leads by **Search by mobile number**, **Filter by Date** (Today, Last 7 Days, Last 30 Days, or custom range), **Follow-up Status** (`New`, `Contacted`, `Interested`, `Joined`, `Not Interested`), or **Consent** (`Consent Granted`, `No Consent`).
4. In the leads table, view each visitor's mobile number, first/last attended dates, attempt count, latest score, verification type (`SMS Verified` or `Mock (Dev)`), consent status, and follow-up badge.
5. Use the row action icons to:
   - **Copy mobile number**
   - **Call prospective student** (active when marketing consent is granted for live-verified numbers)
   - **Edit & update lead** (update Mobile Number, Follow-up Status, Marketing Consent, and Administrator Notes)
   - **View demo attempt history** (see all attempts, subjects, scores, and accuracy)
   - **Delete demo lead** (permanently remove the lead)

*(Note: CSV/Excel export is not currently available for Demo Leads.)*

---

### 2.8 Results & Analytics

**Purpose:** Displays academy-wide test performance, subject averages, and the student rank leaderboard, with Excel export and print support.

**Navigation:** Left Sidebar → **Platform Operations** → **Results & Analytics**.

**How to Use:**
1. Open **Results & Analytics** to view the top summary cards:
   - **Total Attempts Evaluated**
   - **Academy Average Score** (out of 720, with overall accuracy %)
   - **Highest Score Benchmark** (with Rank 1 percentile)
   - **Pass / Qualification Rate** (% scoring ≥ 50% cutoff)
2. Review the three subject cards (**Physics** Max 180, **Chemistry** Max 180, **Biology** Max 360) for average subject scores.
3. In the **Student Leaderboard & Rank Registry**, filter by **All Cohorts**, **INTERNAL**, or **EXTERNAL**, or search by student name, Student ID, or test name.
4. Review each row's Rank, Student ID & Name, Category, Test Paper, Total Score, Accuracy, Correct / Incorrect counts, Subject Breakdown (`P / C / B`), and Percentile.
5. Click **Sync** to refresh data, **Export Excel** to download the leaderboard as an `.xlsx` spreadsheet, or **Print / PDF** to print the report.

*(Note: Chapter-level insights are not yet populated in the current version.)*

---

### 2.9 Roles & Permissions

**Purpose:** Displays the platform's configured access roles and their module-level permission matrix.

**Navigation:** Left Sidebar → **System Configuration** → **Roles & Permissions**.

**How to Use:**
1. Open **Roles & Permissions** to view role summary cards and the **Screen & Module Permissions Matrix** comparing View, Create, Edit, and Delete access across modules.
2. Click **Sync** to refresh the latest role configuration.

> **Access Note:** Standard Academy Administrators have read-only visibility here; creating, editing, or deleting roles is restricted to system-level setup.

---

### 2.10 Settings

**Purpose:** Displays platform-wide academy branding, contact details, default CBT marking parameters, and result release policies.

**Navigation:** Left Sidebar → **System Configuration** → **Settings**.

**How to Use:**
1. Open **Settings** to review:
   - **Academy Branding & Contact Details:** Institution Name, Current Academic Year, Support Email, Support Phone.
   - **CBT Examination Engine & Marking Defaults:** Standard Test Duration (Mins), Correct Answer Marks (+ve), Negative Penalty (-ve), Passing Score Cutoff (%).
   - **Scorecard & Result Release Policy:** Scheduled Release, Immediate Release, or Manual Administrator Release, plus auto-submit, bilingual default, and solution review checkboxes.

> **Access Note:** Modifying and saving global settings is restricted to system-level setup. New tests created in **Test Series** currently initialize using the standard NEET 2026 pattern defaults (180 minutes, +4 / -1).

---

### 2.11 Audit Logs

**Purpose:** Records administrative and security events across the platform so administrators can monitor changes, logins, exports, and access updates.

**Navigation:** Left Sidebar → **System Configuration** → **Audit Logs**.

**How to Use:**
1. Open **Audit Logs** to view the chronological activity table (timestamps in IST), showing **Date & Time**, **Performed by**, **Module**, **Action**, and **Activity** summary.
2. Use the filter bar to narrow results by:
   - Search (`Search actor, activity, target...`)
   - **Module** (`AUTH`, `STUDENTS`, `DEMO_TEST`, `COURSES`, `QUESTION_BANK`, `TEST_SERIES`, `RESULTS`, `ROLES`, `SETTINGS`, `AUDIT_LOGS`)
   - **Action** (`CREATE`, `UPDATE`, `DELETE`, `BULK_IMPORT`, `LOGIN`, `LOGOUT`, `EXPORT`, etc.)
   - **Date Range** (`All time`, `Today`, `Last 7 days`, `Last 30 days`, or `Custom range`)
3. Click **View Details** on any row to open the details drawer showing the actor, target entity, IP address, and a **Field Changes** (`Previous` vs. `New`) table.
4. Click **Export CSV** to download the filtered log history as a CSV file (this export action is also recorded in the audit log).

---

## 3. Student Portal – Complete User Guide

### 3.1 Student Login & Registration

**Purpose:** Allows internal and external students to create their accounts, sign in, and access the Student Portal.

**Navigation:** `/register` (Registration) and `/login` (Login).

![Figure 5: Student Registration Page](docs/screenshots/04-student-register.png)
*Figure 5: Student registration page (`/register`) supporting **Continue with Google** or email/password signup.*

**How to Use:**
1. **First-Time Registration (`/register`):**
   - Enter your **Email address**, **Create password** (minimum 8 characters), and **Confirm password**, then click **Create my student account**—or click **Continue with Google**.
   - If email verification is required, check your inbox, click the verification link, and continue to `/login`.
2. **Signing In (`/login`):**
   - Enter your email and password and click **Sign In to LMS** (or click **Continue with Google**).
3. **Post-Login Access:**
   - **Internal Students** (whose email was added to the internal roster by an Admin) enter `/dashboard/student` immediately.
   - **External Students** without an active paid plan are shown the **Access Plans** page (`/plans`) with academy contact details (`+91 98948 50370` / `isharpacademy@gmail.com`). Once an Admin marks their payment as **Paid**, they automatically gain access to `/dashboard/student`.

---

### 3.2 Student Dashboard

**Purpose:** Central workspace where students track their overview, browse practice questions, take Mock Tests, view their syllabus, and review exam analytics.

**Navigation:** `/dashboard/student` (available immediately after authorized login).

**How to Use:**
- Use the top header to switch the global language display (**தமிழ்+EN**, **தமிழ்**, **English**) or open your **My Academic Profile** menu.
- Navigate between the 5 main tabs:
  1. **Overview:** Displays your greeting, Student Roll/ID (with copy button), access pass status, quick buttons (**Practice DPP Questions**, **Explore Mock Tests**), 5 summary stat cards, your next Mock Test card, and enrolled curriculum summary. *(Note: The Study Streak and Daily Target Goal cards display static motivational goals rather than tracked daily progress.)*
  2. **Question Bank:** Displays recent practice questions (up to 12 recent items) with filters for search, Subject, Difficulty, and Question Type. *(Note: This view is for reading question stems and diagrams—answer options, persistent bookmarks, and question-specific solutions are not included in this tab; full solutions appear after completing Mock Tests.)*
  3. **Mock Tests:** Lists all available tests organized by category.
  4. **Curriculum & Syllabus:** Shows active courses and Physics, Chemistry, and Biology cards with chapter and question counts, plus a **Practice DPP** shortcut.
  5. **Learning Activity:** Shows your released exam count, Average Score, Highest Score, Overall Accuracy, Subject-Wise Average Score, and a **Recent Released Results** table with **View Report** links.

---

### 3.3 Accessing Tests

**Purpose:** Helps students find eligible tests, review test rules, and launch or resume an examination.

**Navigation:** Student Portal → **Mock Tests** tab.

**How to Use:**
1. Click the **Mock Tests** tab.
2. Filter tests using the category pills (**All Categories** or a specific category) or search by test name.
3. Check the status badge on each test card:
   - **LIVE:** Ready to start.
   - **IN PROGRESS:** You have an active attempt; click **Resume Test** to continue.
   - **UPCOMING:** Scheduled for a future date/time.
   - **EXPIRED:** Availability window has closed.
   - **COMPLETED:** You have finished the test (view your detailed report from the **Learning Activity** tab → **View Report**).
4. Click **Start Test** (or **View Guidelines**) to open the **Mock Instructions** dialog.
5. Review Duration, Total Marks, Questions, Scheduled date, and Marking Scheme rules (switch between **தமிழ்** and **English** tabs if needed), then click **Start CBT Test Engine** (or **Resume Active Examination**).

---

### 3.4 Attending an Examination

**Purpose:** Provides a full-screen NEET Computer-Based Test (CBT) interface with live timer, automatic answer saving, subject navigation, and question review tracking.

**Navigation:** Automatically opens at `/exam/[attemptId]` when starting or resuming a test.

**Available Exam Controls:**
- **Top Header:**
  - **Autosave Status Pill:** Shows `Autosaving...`, `Answers Saved`, `Offline (Queueing)` (queues answers if internet drops and syncs automatically when reconnected), or `Sync Error`.
  - **Live Countdown Timer:** Counts down remaining time and turns red/pulses during the final 5 minutes. When the timer reaches `00:00`, the exam **automatically submits**.
  - **Language Toggle:** Switch between **தமிழ்** (bilingual Tamil + English) and **EN** (English only).
  - **Fullscreen Toggle:** Enter or exit full-screen mode.
  - **Submit Test:** Opens the submission confirmation dialog.
- **Subject Tabs:** Switch between **All Subjects** or individual subjects (e.g., **Physics**, **Chemistry**, **Biology**) to filter the Question Palette.
- **Question Viewport:**
  - Displays question number, Subject, Chapter, Difficulty, time spent on the current question, and marking scheme (`+4` / `-1`).
  - Click any of the 4 options (A–D) to select or change your answer. *(Note: Numerical text-input questions are not currently supported in the exam runner.)*
- **Bottom Navigation Footer:**
  - **Clear Response:** Removes your selected answer for the current question.
  - **Mark for Review & Next:** Flags the question for later review and moves to the next question.
  - **Previous:** Moves to the previous question.
  - **Save & Next:** Saves your answer and moves to the next question.
- **Question Palette (Right Panel):** Shows all question numbers color-coded by 5 statuses:
  - **Green:** Answered
  - **Red:** Not Answered (visited but no option selected)
  - **Purple:** Marked for Review (no option selected)
  - **Purple with Green Dot:** Answered & Marked for Review
  - **Gray:** Not Visited
  - Click any number to jump directly to that question.
- **Manual Submission:**
  1. Click **Submit Test** in the top-right header.
  2. Review the **Submit Examination?** confirmation modal showing counts for **Answered**, **Unanswered**, and **Review**, plus any remaining time warning.
  3. Click **Confirm & Final Submit** (or **Return to Exam** to keep working).

---

### 3.5 Results & Performance

**Purpose:** Allows students to review their exam score, accuracy, subject-wise breakdown, and question-by-question solutions.

**Navigation:** Automatically displayed after submitting a test (if immediate results are enabled), or via Student Portal → **Learning Activity** tab → **View Report**.

**How to Use:**
1. If results are withheld by academy policy, you will see an **Examination Submitted Successfully** confirmation with a **Return to Student Dashboard** button.
2. When results are released, review:
   - **Marks Scored** (total score out of max marks and percentage, including any negative marking deductions)
   - **Correct Answers**, **Incorrect Answers**, **Unanswered**, and **Accuracy Rate**
   - **Subject-Wise Score Breakdown** (Physics, Chemistry, Biology)
3. Scroll to **Question-by-Question Solution Review**:
   - Filter by **All**, **Correct**, **Incorrect**, or **Skipped**.
   - Expand any question to compare **YOUR CHOICE** against the **CORRECT** option and read the **Official Solution & Key Explanation** (in Tamil and English).
4. **Reattempts:** Reattempting a test is governed by the **Max Attempts** limit set by the administrator; if a test allows multiple attempts, a new attempt can be started from **Mock Tests** until the limit is reached.

---

### 3.6 Profile & Account Management

**Purpose:** Allows students to view their Student ID, email, and access tier, update their display name, and sign out securely.

**Navigation:** Student Portal → Top-right profile menu → **My Academic Profile** (or **Sign Out**).

**How to Use:**
1. Click your name/avatar in the top-right header and select **My Academic Profile**.
2. View your **Student Roll / ID** (with copy button), **Access Tier** (`INTERNAL PASS` or `EXTERNAL PASS`), and **Registered Email**.
3. Update your **Display Name** if needed and save. *(Note: Changing your password is not available inside the profile dialog.)*
4. To log out, open the profile menu and click **Sign Out** → **Yes, Log Out**.

---

## 4. Public Demo Test Workflow

**Purpose:** Lets prospective students experience the I-Sharp Academy NEET CBT interface without creating a full account, while capturing verified mobile numbers as demo leads for the academy.

**Navigation:** Landing page (`/#academy`) → **Attend Free Demo Test**, or Login page (`/login`) → **Attend Free Demo Test** (`/demo-test`).

![Figure 6: Public Demo Test OTP Verification Screen](docs/screenshots/06-demo-test-otp-gate.png)
*Figure 6: Public Demo Test mobile verification screen (`/demo-test`) collecting a 10-digit Indian mobile number and optional marketing consent before sending the OTP.*

**Step-by-Step Workflow:**
1. **Open the Demo Test:** From `/` or `/login`, click **Attend Free Demo Test** to open `/demo-test`.
2. **Enter Mobile Number:** Enter a 10-digit Indian mobile number (`+91`), optionally check the marketing consent box, and click **Send OTP**.
3. **Complete OTP Verification:**
   - Enter the 6-digit OTP and click **Verify & Start Demo Test** (or use **Resend OTP** / **Change number** if needed).
   - *Important Note:* In testing/demo environments, OTP verification uses a **simulated OTP** (`123456`). Live SMS OTP delivery is not yet connected.
4. **Configure Demo Test in the Lobby:**
   - **1. Select Subject:** Choose **Physics Only** (`இயற்பியல்`), **Chemistry Only** (`வேதியியல்`), **Biology Only** (`உயிரியல்`), or **All 3 Subjects** (`Phy + Chem + Bio`).
   - **2. Select Language:** Choose **தமிழ் + English** or **English Only**.
   - **3. Choose Test Duration:** Select one of the question-count and duration packs configured by the administrator.
   - Review **Your Test Summary** and **NTA Marking Protocol** (`+4` / `-1` / `0`), then click **Start Free Demo Test**.
5. **Attend & Submit:** Answer questions using the CBT interface (supports keyboard shortcuts `1–4` and `ArrowLeft`/`ArrowRight`, subject tabs, Mark for Review, and Question Palette) and click **Submit Test** → confirm submission.
6. **View Scorecard & CTA:** Review the **Demo Test Diagnostic Performance Report** (Total Score, Accuracy Rate, Time Taken, Attempted Ratio, Subject-Wise Breakdown, and Question-by-Question Solution Review). Click **Retake with New Questions** for a fresh non-repeating question set, or **Join iSharp Academy** to go to `/register`.
7. **Admin Lead Follow-Up:** The visitor's phone number, consent status, and attempt scores are immediately visible to administrators under **Test Series** → **Login Demo Control** → **Demo Leads**.

---

## 5. Complete End-to-End Client Demo

Follow this sequence during a live client meeting in an authorized demo environment.

### Demo 1 – Internal Student Workflow
1. Open `/administration` and sign in as **Administrator**.
2. Go to **Students**, click **Add internal student**, enter a demo student name and email, and save.
3. Go to **Test Series**, select a category, verify an **Active** test exists (or activate one), and note its name.
4. Click **Sign out securely** to log out of the Admin Portal.
5. Open `/register` (or `/login` with Google) using the exact internal student email, create a password, and sign in at `/login`.
6. Verify the student lands directly on `/dashboard/student` with `INTERNAL` pass status.
7. Open **Mock Tests**, click **Start Test** → **Start CBT Test Engine**, answer several questions, test **Mark for Review & Next**, and click **Submit Test** → **Confirm & Final Submit**.
8. View the student's **Scorecard** and **Solution Review**, then sign out.
9. Sign back in at `/administration`, open **Results & Analytics**, and show the student's attempt and ranking on the **Student Leaderboard**.

### Demo 2 – External Student Workflow
1. Open `/register`, register a new email address that is **not** on the internal roster, and sign in at `/login`.
2. Show that the external student is automatically directed to `/plans` (**Access Plans**) because payment is pending.
3. In another browser/window (or after signing out), sign in at `/administration`, open **Students** → **External**, locate the student, click **Access**, set **Payment status** to **Paid**, enter a reason, and save.
4. Return to `/login` as the external student and show that they now access `/dashboard/student` and can attend **Mock Tests** and view results.
5. Optionally demonstrate **Convert** (to upgrade an external student to Internal) or **Suspend / Activate** in **Students**.

### Demo 3 – Question Bank and Test Creation
1. In the Admin Portal, open **Courses** to show the local Syllabus/Curriculum planner (Subjects, Chapters, Topics).
2. Open **Question Bank**, select **Physics**, click **Add Question**, add a bilingual Tamil + English MCQ with explanation, and save.
3. Click **Import Excel** to demonstrate the `.xlsx` template download, bulk upload, and duplicate/error reporting.
4. Open **Test Series**, click **Add** in the **Categories** panel to create a new category (e.g., *Client Demo Tests*).
5. Click **Create Test**, enter a test name, choose **Automatic Selection**, set Physics/Chemistry/Biology counts on **Subjects & Chapters**, click **Generate Questions** on **Questions**, verify auto-calculated duration on **Settings**, check **Active (Available to students)** on **Test Details**, and save.
6. Switch to **Manual Selection** on a test (or click **Replace** on a question) to demonstrate picking individual questions from the bank, and click **Preview** to show the printable Question Paper and Answer Key.

### Demo 4 – Public Demo Test and Lead Management
1. Open `/login` (or `/`) and click **Attend Free Demo Test** to open `/demo-test`.
2. Enter an authorized test 10-digit mobile number, check consent, click **Send OTP**, enter the simulated test OTP (`123456` in test mode), and click **Verify & Start Demo Test**.
3. Choose Subject, Language, and Duration in the lobby and click **Start Free Demo Test**.
4. Answer a few questions, submit the test, and show the **Diagnostic Performance Report** and **Join iSharp Academy** CTA.
5. Sign in at `/administration` → **Test Series** → **Login Demo Control** → **Demo Leads** to show the newly recorded mobile number, attempt history, score, and follow-up status controls.

---

## 6. Frequently Asked Questions (FAQ)

1. **How do I create a student account?**
   For **Internal Students**, open **Students** in the Admin Portal and click **Add internal student** with their name and email; the student then activates their login at `/register` or via Google Sign-In using that email. **External Students** register directly at `/register`.

2. **What is the difference between internal and external students?**
   Internal students are pre-approved by an administrator on the internal roster and receive free access (`INTERNAL · FREE`) immediately upon login. External students self-register (`EXTERNAL · PAID`) and require an administrator to mark their payment status as **Paid** before accessing tests.

3. **How do students receive login access?**
   Students do not receive auto-emailed passwords from the Admin Portal. They sign up at `/register` (with email + password) or sign in at `/login` with **Continue with Google**.

4. **How do I add questions?**
   Open **Question Bank**, choose **Physics**, **Chemistry**, or **Biology**, click **Add Question**, fill in the chapter, difficulty, Tamil/English question text, options, correct answer, and solution, then save.

5. **How do I import questions?**
   Open **Question Bank**, click **Template** to download the `.xlsx` Excel template, fill in up to 500 rows, and click **Import Excel** to upload the `.xlsx` file. Failed rows can be downloaded, fixed, and re-uploaded.

6. **How do I create a test?**
   Open **Test Series**, select or create a category, click **Create Test**, fill in **Test Details**, configure **Subjects & Chapters**, generate or manually pick **Questions**, verify **Settings**, mark the test **Active**, and save.

7. **How is the test duration calculated?**
   When **Automatically Calculate Duration** is checked in **Settings**, the platform allocates **1 minute per question** (matching the 180-question / 180-minute NEET standard). You can uncheck it to set a custom duration manually.

8. **How do students attend a test?**
   Students log in at `/login`, open the **Mock Tests** tab, click **Start Test** on a **LIVE** test, review the instructions, and click **Start CBT Test Engine**.

9. **How do I check student results?**
   Open **Results & Analytics** in the Admin Portal to view academy averages, subject scores, and the **Student Leaderboard & Rank Registry**, or click **Export Excel** to download the full report.

10. **How does the demo test work?**
    Prospective students open `/demo-test`, verify a 10-digit mobile number via OTP (currently simulated for testing), choose a subject, language, and duration pack, and complete a randomized, non-repeating CBT test with an instant diagnostic scorecard.

11. **Where can I find demo student phone numbers?**
    Open the Admin Portal → **Test Series** → **Login Demo Control** → **Demo Leads**. You can filter by date, consent, or follow-up status, view attempt scores, and update follow-up notes.
