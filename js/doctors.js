
import { db } from "./firebase.js";

import {
    collection,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// عناصر الصفحة
const grid = document.getElementById("doctorsGrid");
const emptyState = document.getElementById("emptyState");
const nameSearch = document.getElementById("nameSearch");
const specialtyFilter = document.getElementById("specialtyFilter");
const areaFilter = document.getElementById("areaFilter");
const resultsCount = document.getElementById("resultsCount");

let doctors = [];

// حماية النصوص قبل عرضها داخل HTML
function safeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[char]));
}

// تعبئة خيارات الفلاتر
function fillFilter(select, values, firstLabel) {
    if (!select) return;

    const currentValue = select.value;

    select.innerHTML = `<option value="">${firstLabel}</option>`;

    [...new Set(values.filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "ar"))
        .forEach(value => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = value;
            select.appendChild(option);
        });

    if (values.includes(currentValue)) {
        select.value = currentValue;
    }
}

// تجهيز الفلاتر
function prepareFilters() {
    fillFilter(
        specialtyFilter,
        doctors.map(doctor => doctor.specialty),
        "كل التخصصات"
    );

    fillFilter(
        areaFilter,
        doctors.map(doctor => doctor.area),
        "كل المناطق"
    );

    const params = new URLSearchParams(window.location.search);
    const specialty = params.get("specialty");

    if (
        specialty &&
        [...specialtyFilter.options].some(option => option.value === specialty)
    ) {
        specialtyFilter.value = specialty;
    }
}

// عرض الأطباء
function renderDoctors(list) {
    if (!grid || !emptyState || !resultsCount) return;

    grid.innerHTML = "";
    resultsCount.textContent = `${list.length} نتيجة`;
    emptyState.style.display = list.length ? "none" : "block";

    list.forEach(doctor => {
        const card = document.createElement("article");
        card.className = "doctor-card";

        const phone = String(doctor.phone || "").replace(/[^\d+]/g, "");

        const phoneLink = phone
            ? `<a class="small-btn" href="tel:${safeText(phone)}">اتصال</a>`
            : "";

        const source = String(doctor.source || "");
        const sourceLink = /^https:\/\//i.test(source)
            ? `<a class="small-btn" href="${safeText(source)}" target="_blank" rel="noopener noreferrer">المصدر</a>`
            : "";

        card.innerHTML = `
            <div class="doctor-top">
                <div class="doctor-avatar">✚</div>

                <div>
                    <h3>${safeText(doctor.name)}</h3>
                    <div class="doctor-specialty">
                        ${safeText(doctor.specialty)}
                    </div>
                </div>
            </div>

            <div class="doctor-info">
                <span>🏥 ${safeText(doctor.clinic)}</span>
                <span>📍 ${safeText(doctor.area)} – ${safeText(doctor.address)}</span>
                <span>☎ ${safeText(doctor.phone || "غير منشور")}</span>
            </div>

            <div class="doctor-actions">
                ${phoneLink}
                ${sourceLink}
            </div>
        `;

        grid.appendChild(card);
    });
}

// البحث والتصفية
function filterDoctors() {
    const term = nameSearch?.value.trim().toLowerCase() || "";
    const specialty = specialtyFilter?.value || "";
    const area = areaFilter?.value || "";

    const filtered = doctors.filter(doctor => {
        const searchable = [
            doctor.name,
            doctor.clinic,
            doctor.specialty,
            doctor.area,
            doctor.address
        ].join(" ").toLowerCase();

        return searchable.includes(term)
            && (!specialty || doctor.specialty === specialty)
            && (!area || doctor.area === area);
    });

    renderDoctors(filtered);
}

// ربط أحداث البحث والفلاتر
function setupFilters() {
    [nameSearch, specialtyFilter, areaFilter].forEach(element => {
        if (!element) return;

        element.addEventListener("input", filterDoctors);
        element.addEventListener("change", filterDoctors);
    });

    const resetButton = document.getElementById("resetFilters");

    if (resetButton) {
        resetButton.addEventListener("click", () => {
            if (nameSearch) nameSearch.value = "";
            if (specialtyFilter) specialtyFilter.value = "";
            if (areaFilter) areaFilter.value = "";

            filterDoctors();
        });
    }
}

// تحميل الأطباء ومتابعة أي تغييرات من Firestore
function loadDoctors() {
    if (grid) {
        grid.innerHTML = "<p>جاري تحميل الأطباء...</p>";
    }

    onSnapshot(
        collection(db, "doctors"),

        snapshot => {
            doctors = snapshot.docs.map(item => ({
                id: Number(item.id),
                ...item.data()
            }));

            doctors.sort((a, b) => a.id - b.id);

            prepareFilters();
            filterDoctors();
        },

        error => {
            console.error("Error loading doctors:", error);

            if (grid) {
                grid.innerHTML = `
                    <p class="error">
                        تعذر تحميل قائمة الأطباء. يرجى المحاولة لاحقاً.
                    </p>
                `;
            }
        }
    );
}

// تشغيل الصفحة
setupFilters();
loadDoctors();