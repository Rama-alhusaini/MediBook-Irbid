import { doctors } from "./doctors-data.js";

// =====================================
// 1. القائمة الرئيسية
// =====================================

const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");

if (menuToggle && mainNav) {

    menuToggle.addEventListener("click", () => {
        mainNav.classList.toggle("open");
    });

    // إغلاق القائمة عند الضغط على أي رابط
    // يعمل حتى مع الروابط التي يضيفها auth.js لاحقًا
    mainNav.addEventListener("click", (event) => {

        const link = event.target.closest("a");

        if (link) {
            mainNav.classList.remove("open");
        }

    });

}

// =====================================
// 2. عدد الأطباء في الصفحة الرئيسية
// =====================================

const count = document.getElementById("homeDoctorCount");

if (count) {
    count.textContent = doctors.length;
}