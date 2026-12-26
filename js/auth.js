
import { auth, db } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    deleteUser,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    doc,
    setDoc,
    getDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// =====================================
// 1. تحديد الصفحة الحالية
// =====================================

const currentPage =
    window.location.pathname.split("/").pop() || "index.html";

const isLoginPage = currentPage === "login.html";
const isSignupPage = currentPage === "signup.html";

const isStaffPage =
    currentPage === "staff.html" ||
    currentPage === "staff-dashboard.html";

const publicPages = [
    "index.html",
    "doctors.html",
    "login.html",
    "signup.html"
];

const protectedPages = [
    "booking.html",
    "my-appointments.html",
    "dashboard.html"
];

// صفحة الموظفة لها نظام تسجيل دخول خاص بها في staff.html
if (!isStaffPage) {

    let authActionInProgress = false;

    // =====================================
    // 2. بناء القائمة الرئيسية
    // =====================================

    function buildNavigation(role) {

        const mainNav = document.getElementById("mainNav");

        if (!mainNav) return;

        mainNav.innerHTML = "";

        let links = [];

        // قائمة الزائر
        if (role === "guest") {

            links = [
                { text: "الرئيسية", href: "index.html" },
                { text: "الأطباء", href: "doctors.html" },
                { text: "تسجيل الدخول", href: "login.html" },
                { text: "Staff", href: "staff.html" }
            ];
        }

        // قائمة المريض بعد تسجيل الدخول
        else if (role === "patient") {

            links = [
                { text: "الرئيسية", href: "index.html" },
                { text: "الأطباء", href: "doctors.html" },
                { text: "احجز موعد", href: "booking.html" },
                { text: "مواعيدي", href: "my-appointments.html" }
            ];
        }

        links.forEach(link => {

            const a = document.createElement("a");

            a.href = link.href;
            a.textContent = link.text;

            if (link.href === currentPage) {
                a.classList.add("active");
            }

            mainNav.appendChild(a);
        });

        // تسجيل الخروج للمريض
        if (role === "patient") {

            const logoutButton = document.createElement("button");

            logoutButton.type = "button";
            logoutButton.id = "navLogoutButton";
            logoutButton.textContent = "تسجيل الخروج";

            logoutButton.style.cssText = `
                background: #e53935;
                color: white;
                border: none;
                border-radius: 6px;
                padding: 9px 15px;
                margin: 5px;
                cursor: pointer;
                font-family: inherit;
                font-size: 14px;
            `;

            logoutButton.addEventListener("click", logoutUser);

            mainNav.appendChild(logoutButton);
        }

        mainNav.style.visibility = "visible";
    }

    // =====================================
    // 3. تسجيل الخروج
    // =====================================

    async function logoutUser() {

        try {

            await signOut(auth);

            window.location.replace("index.html");

        } catch (error) {

            console.error("LOGOUT ERROR:", error);

            alert("حدث خطأ أثناء تسجيل الخروج.");
        }
    }

    const logoutBtn = document.getElementById("logoutBtn");

    if (logoutBtn) {
        logoutBtn.addEventListener("click", logoutUser);
    }

    const logoutLink = document.getElementById("logoutLink");

    if (logoutLink) {

        logoutLink.addEventListener("click", event => {
            event.preventDefault();
            logoutUser();
        });
    }

    // =====================================
    // 4. إنشاء حساب مريض
    // =====================================

    const signupForm = document.getElementById("signupForm");

    if (signupForm) {

        signupForm.addEventListener("submit", async event => {

            event.preventDefault();

            if (authActionInProgress) return;

            const name =
                document.getElementById("fullName").value.trim();

            const email =
                document.getElementById("signupEmail").value.trim();

            const password =
                document.getElementById("signupPassword").value;

            if (!name || !email || !password) {
                alert("يرجى تعبئة جميع الحقول.");
                return;
            }

            if (password.length < 6) {
                alert("كلمة المرور يجب أن تكون 6 أحرف على الأقل.");
                return;
            }

            authActionInProgress = true;

            const signupButton =
                document.getElementById("signupBtn");

            if (signupButton) {
                signupButton.disabled = true;
            }

            let createdUser = null;

            try {

                const result =
                    await createUserWithEmailAndPassword(
                        auth,
                        email,
                        password
                    );

                createdUser = result.user;

                await setDoc(doc(db, "users", createdUser.uid), {
                    name,
                    email,
                    role: "patient",
                    createdAt: serverTimestamp()
                });

                alert("تم إنشاء الحساب بنجاح!");

                window.location.replace("dashboard.html");

            } catch (error) {

                console.error("SIGN UP ERROR:", error);

                if (createdUser) {

                    try {
                        await deleteUser(createdUser);
                    } catch (deleteError) {

                        console.error(deleteError);

                        try {
                            await signOut(auth);
                        } catch (signOutError) {
                            console.error(signOutError);
                        }
                    }
                }

                authActionInProgress = false;

                if (signupButton) {
                    signupButton.disabled = false;
                }

                buildNavigation("guest");

                if (error.code === "auth/email-already-in-use") {
                    alert("هذا البريد الإلكتروني مسجل مسبقاً.");
                } else if (error.code === "auth/weak-password") {
                    alert("كلمة المرور ضعيفة.");
                } else if (error.code === "auth/invalid-email") {
                    alert("البريد الإلكتروني غير صحيح.");
                } else {
                    alert("حدث خطأ أثناء إنشاء الحساب: " + error.message);
                }
            }
        });
    }

    // =====================================
    // 5. تسجيل دخول المريض
    // =====================================

    const loginForm = document.getElementById("loginForm");

    if (loginForm) {

        loginForm.addEventListener("submit", async event => {

            event.preventDefault();

            if (authActionInProgress) return;

            const email =
                document.getElementById("loginEmail").value.trim();

            const password =
                document.getElementById("loginPassword").value;

            if (!email || !password) {
                alert("يرجى إدخال البريد الإلكتروني وكلمة المرور.");
                return;
            }

            authActionInProgress = true;

            const loginButton =
                document.getElementById("loginBtn");

            if (loginButton) {
                loginButton.disabled = true;
            }

            try {

                const result =
                    await signInWithEmailAndPassword(
                        auth,
                        email,
                        password
                    );

                const user = result.user;

                const userDoc =
                    await getDoc(doc(db, "users", user.uid));

                if (!userDoc.exists()) {

                    await signOut(auth);

                    throw new Error(
                        "لم يتم العثور على بيانات المستخدم."
                    );
                }

                const role = userDoc.data().role;

                if (role === "staff") {

                    window.location.replace("staff.html");

                } else if (role === "patient") {

                    // بعد دخول المريض ينتقل إلى لوحة المريض
                    window.location.replace("dashboard.html");

                } else {

                    await signOut(auth);

                    throw new Error("نوع الحساب غير صالح.");
                }

            } catch (error) {

                console.error("LOGIN ERROR:", error);

                authActionInProgress = false;

                if (loginButton) {
                    loginButton.disabled = false;
                }

                buildNavigation("guest");

                if (
                    error.code === "auth/invalid-credential" ||
                    error.code === "auth/wrong-password" ||
                    error.code === "auth/user-not-found"
                ) {
                    alert("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
                } else if (error.code === "auth/invalid-email") {
                    alert("البريد الإلكتروني غير صحيح.");
                } else {
                    alert(error.message);
                }
            }
        });
    }

    // =====================================
    // 6. التحقق من حالة تسجيل الدخول
    // =====================================

    const mainNav = document.getElementById("mainNav");

    if (mainNav) {
        mainNav.style.visibility = "hidden";
    }

    onAuthStateChanged(auth, async user => {

        if (authActionInProgress) return;

        // الزائر
        if (!user) {

            if (publicPages.includes(currentPage)) {

                buildNavigation("guest");

            } else if (protectedPages.includes(currentPage)) {

                window.location.replace("login.html");

            } else {

                buildNavigation("guest");
            }

            return;
        }

        try {

            const userDoc =
                await getDoc(doc(db, "users", user.uid));

            if (!userDoc.exists()) {

                await signOut(auth);

                window.location.replace("login.html");

                return;
            }

            const userData = userDoc.data();
            const role = userData.role;

            if (role !== "patient" && role !== "staff") {

                await signOut(auth);

                window.location.replace("login.html");

                return;
            }

            // حساب الموظفة
            if (role === "staff") {

                window.location.replace("staff.html");

                return;
            }

            // حساب المريض
            if (role === "patient") {

                // إذا كان المريض في صفحة الدخول أو التسجيل
                // نحوله إلى لوحة المريض
                if (isLoginPage || isSignupPage) {

                    window.location.replace("dashboard.html");

                    return;
                }

                buildNavigation("patient");

                if (currentPage === "dashboard.html") {

                    const welcomeMessage =
                        document.getElementById("welcomeMessage");

                    if (welcomeMessage) {
                        welcomeMessage.textContent =
                            `مرحباً، ${userData.name || user.email} ❤️`;
                    }
                }
            }

        } catch (error) {

            console.error("AUTH CHECK ERROR:", error);

            alert("تعذر التحقق من الحساب. يرجى المحاولة مرة أخرى.");
        }
    });
}