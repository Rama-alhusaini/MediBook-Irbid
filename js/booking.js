
import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// =====================================
// 1. المتغيرات الأساسية
// =====================================

let doctors = [];
let currentEditingAppointment = null;
let timesRequestId = 0;

const availableTimes = [
    "09:00", "09:30",
    "10:00", "10:30",
    "11:00", "11:30",
    "12:00", "12:30",
    "13:00", "13:30"
];

// =====================================
// 2. أدوات مساعدة
// =====================================

function getElement(...ids) {
    for (const id of ids) {
        const element = document.getElementById(id);
        if (element) return element;
    }

    return null;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getSlotId(doctorId, date, time) {
    return `${Number(doctorId)}_${date}_${time}`;
}

function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function isValidDateString(value) {
    if (typeof value !== "string") return false;

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const date = new Date(year, month - 1, day);

    return (
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
    );
}

function isFutureDateTime(date, time) {
    if (!isValidDateString(date)) return false;
    if (!availableTimes.includes(time)) return false;

    return new Date(`${date}T${time}:00`) > new Date();
}

function showMessage(message, type = "success") {
    const messageElement = getElement("message", "bookingMessage");

    if (messageElement) {
        messageElement.textContent = message;
        messageElement.className = `message ${type}`;
        messageElement.style.display = "block";
    } else {
        alert(message);
    }
}

function getDoctorById(id) {
    return doctors.find(
        doctor => String(doctor.id) === String(id)
    );
}

// =====================================
// 3. تحميل الأطباء من Firestore
// =====================================

async function loadDoctorsFromFirestore() {
    try {
        const snapshot = await getDocs(collection(db, "doctors"));

        doctors = snapshot.docs.map(item => ({
            ...item.data(),
            id: Number(item.id)
        }));

        doctors.sort((a, b) => a.id - b.id);

        if (doctors.length === 0) {
            throw new Error("لا يوجد أطباء في قاعدة البيانات.");
        }

        populateDoctors();

        console.log("Doctors loaded:", doctors.length);

    } catch (error) {
        console.error("Loading doctors error:", error);
        throw error;
    }
}

// =====================================
// 4. التحقق من تسجيل الدخول
// =====================================

function waitForAuth() {
    return new Promise(resolve => {
        let unsubscribe = null;

        unsubscribe = onAuthStateChanged(auth, user => {
            if (unsubscribe) unsubscribe();
            resolve(user);
        });
    });
}

async function getCurrentPatient() {
    const user = auth.currentUser;

    if (!user) {
        throw new Error("يرجى تسجيل الدخول أولاً.");
    }

    const userRef = doc(db, "users", user.uid);
    const userSnapshot = await getDoc(userRef);

    if (!userSnapshot.exists()) {
        throw new Error("بيانات حسابك غير موجودة.");
    }

    const userData = userSnapshot.data();

    if (userData.role !== "patient") {
        throw new Error("هذه الخدمة متاحة لحسابات المرضى فقط.");
    }

    return {
        uid: user.uid,
        name: userData.name || "",
        email: userData.email || ""
    };
}

// =====================================
// 5. تعبئة قائمة الأطباء
// =====================================

function populateDoctors() {
    const doctorSelect = getElement("doctor");

    if (doctorSelect) {
        doctorSelect.innerHTML = `
            <option value="">اختر الطبيب</option>

            ${doctors.map(doctor => `
                <option value="${escapeHTML(doctor.id)}">
                    ${escapeHTML(doctor.name)} -
                    ${escapeHTML(doctor.specialty)}
                </option>
            `).join("")}
        `;
    }

    const editDoctorSelect = getElement("editAppointmentDoctor");

    if (editDoctorSelect) {
        editDoctorSelect.innerHTML = `
            <option value="">اختر الطبيب</option>

            ${doctors.map(doctor => `
                <option value="${escapeHTML(doctor.id)}">
                    ${escapeHTML(doctor.name)} -
                    ${escapeHTML(doctor.specialty)}
                </option>
            `).join("")}
        `;
    }
}

// =====================================
// 6. جلب الأوقات المتاحة
// =====================================

async function getAvailableTimes(
    doctorId,
    date,
    excludedSlotId = null
) {
    if (!doctorId || !date) return [];

    const slotsQuery = query(
        collection(db, "appointmentSlots"),
        where("doctorId", "==", Number(doctorId)),
        where("appointmentDate", "==", date)
    );

    const snapshot = await getDocs(slotsQuery);

    const bookedTimes = snapshot.docs
        .filter(item => item.id !== excludedSlotId)
        .map(item => item.data().appointmentTime);

    return availableTimes.filter(time => {
        return (
            !bookedTimes.includes(time) &&
            isFutureDateTime(date, time)
        );
    });
}

// =====================================
// 7. تحديث أوقات الحجز الجديد
// =====================================

async function loadBookingTimes() {
    const doctorSelect = getElement("doctor");
    const dateInput = getElement("date");
    const timeSelect = getElement("time");

    if (!doctorSelect || !dateInput || !timeSelect) return;

    const doctorId = doctorSelect.value;
    const date = dateInput.value;

    const requestId = ++timesRequestId;

    timeSelect.innerHTML = `
        <option value="">اختر الوقت</option>
    `;

    if (!doctorId || !date) return;

    if (!isValidDateString(date) || date < getTodayDate()) {
        showMessage("يرجى اختيار تاريخ صحيح وغير سابق.", "error");
        return;
    }

    try {
        const times = await getAvailableTimes(doctorId, date);

        if (requestId !== timesRequestId) return;

        if (times.length === 0) {
            timeSelect.innerHTML = `
                <option value="">لا توجد أوقات متاحة</option>
            `;
            return;
        }

        timeSelect.innerHTML = `
            <option value="">اختر الوقت</option>

            ${times.map(time => `
                <option value="${time}">${time}</option>
            `).join("")}
        `;

    } catch (error) {
        console.error("Error loading booking times:", error);

        showMessage(
            "حدث خطأ أثناء تحميل الأوقات المتاحة.",
            "error"
        );
    }
}

// =====================================
// 8. حجز موعد جديد
// =====================================

async function addAppointment(event) {
    if (event) event.preventDefault();

    const submitBtn = getElement("submitBtn");

    try {
        if (submitBtn) submitBtn.disabled = true;

        const patient = await getCurrentPatient();

        const patientName = getElement("patientName")?.value.trim();
        const nationalId = getElement("nationalId")?.value.trim();
        const patientPhone = getElement("patientPhone")?.value.trim();

        const doctorId = getElement("doctor")?.value;
        const appointmentDate = getElement("date")?.value;
        const appointmentTime = getElement("time")?.value;

        if (
            !patientName ||
            !nationalId ||
            !patientPhone ||
            !doctorId ||
            !appointmentDate ||
            !appointmentTime
        ) {
            showMessage("يرجى تعبئة جميع الحقول.", "error");
            return;
        }

        if (!/^\d{10}$/.test(nationalId)) {
            showMessage(
                "الرقم الوطني يجب أن يتكون من 10 أرقام.",
                "error"
            );
            return;
        }

        if (!/^\d{10}$/.test(patientPhone)) {
            showMessage(
                "رقم الهاتف يجب أن يتكون من 10 أرقام.",
                "error"
            );
            return;
        }

        if (!isFutureDateTime(appointmentDate, appointmentTime)) {
            showMessage(
                "يرجى اختيار تاريخ ووقت متاحين في المستقبل.",
                "error"
            );
            return;
        }

        const doctor = getDoctorById(doctorId);

        if (!doctor) {
            showMessage("الطبيب المختار غير موجود.", "error");
            return;
        }

        const appointmentRef = doc(collection(db, "appointments"));

        const slotId = getSlotId(
            doctor.id,
            appointmentDate,
            appointmentTime
        );

        const slotRef = doc(db, "appointmentSlots", slotId);

        const appointmentData = {
            patientUid: patient.uid,
            patientName,
            nationalId,
            patientPhone,

            doctorId: Number(doctor.id),
            doctorName: doctor.name,
            specialty: doctor.specialty,
            clinic: doctor.clinic,
            address: doctor.address,
            doctorPhone: doctor.phone,

            appointmentDate,
            appointmentTime,

            status: "booked",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };

        await runTransaction(db, async transaction => {
            const slotSnapshot = await transaction.get(slotRef);

            if (slotSnapshot.exists()) {
                throw new Error(
                    "هذا الموعد محجوز مسبقاً. اختاري وقتاً آخر."
                );
            }

            transaction.set(appointmentRef, appointmentData);

            transaction.set(slotRef, {
                doctorId: Number(doctor.id),
                appointmentDate,
                appointmentTime,
                appointmentId: appointmentRef.id,
                createdAt: serverTimestamp()
            });
        });

        showMessage("تم حجز الموعد بنجاح! ❤️", "success");

        const form = getElement("bookingForm");

        if (form) form.reset();

        const timeSelect = getElement("time");

        if (timeSelect) {
            timeSelect.innerHTML = `
                <option value="">اختر الوقت</option>
            `;
        }

    } catch (error) {
        console.error("Booking error:", error);

        showMessage(
            error.message || "حدث خطأ أثناء الحجز.",
            "error"
        );

    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
}

// =====================================
// 9. عرض مواعيد المريض
// =====================================

async function displayAppointments() {
    const container = getElement("appointmentsList");

    if (!container) return;

    container.innerHTML = `
        <p>جاري تحميل المواعيد...</p>
    `;

    try {
        const patient = await getCurrentPatient();

        const nationalIdInput = getElement("searchNationalId");
        const searchNationalId = nationalIdInput?.value.trim() || "";

        if (!/^\d{10}$/.test(searchNationalId)) {
            container.innerHTML = `
                <p class="error">
                    يرجى إدخال رقم وطني صحيح مكوّن من 10 أرقام.
                </p>
            `;
            return;
        }

        const appointmentsQuery = query(
            collection(db, "appointments"),
            where("patientUid", "==", patient.uid)
        );

        const snapshot = await getDocs(appointmentsQuery);

        let patientAppointments = snapshot.docs.map(item => ({
            id: item.id,
            ...item.data()
        }));

        patientAppointments = patientAppointments.filter(
            appointment => appointment.nationalId === searchNationalId
        );

        patientAppointments.sort((a, b) => {
            const dateA = `${a.appointmentDate || ""} ${a.appointmentTime || ""}`;
            const dateB = `${b.appointmentDate || ""} ${b.appointmentTime || ""}`;

            return dateA.localeCompare(dateB);
        });

        if (patientAppointments.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="display:block;">
                    <div class="empty-icon">📅</div>
                    <h3>لا توجد مواعيد</h3>
                    <p>
                        لم يتم العثور على مواعيد مرتبطة بهذا الرقم الوطني في حسابك.
                    </p>
                </div>
            `;
            return;
        }

        container.innerHTML = patientAppointments.map(appointment => {
            const isBooked = appointment.status === "booked";

            return `
                <div class="appointment-card">

                    <h3>${escapeHTML(appointment.doctorName)}</h3>

                    <p>
                        <strong>التخصص:</strong>
                        ${escapeHTML(appointment.specialty)}
                    </p>

                    <p>
                        <strong>العيادة:</strong>
                        ${escapeHTML(appointment.clinic)}
                    </p>

                    <p>
                        <strong>العنوان:</strong>
                        ${escapeHTML(appointment.address)}
                    </p>

                    <p>
                        <strong>التاريخ:</strong>
                        ${escapeHTML(appointment.appointmentDate)}
                    </p>

                    <p>
                        <strong>الوقت:</strong>
                        ${escapeHTML(appointment.appointmentTime)}
                    </p>

                    <p>
                        <strong>الحالة:</strong>
                        <span class="${isBooked ? "status-booked" : "status-cancelled"}">
                            ${isBooked ? "محجوز" : "ملغي"}
                        </span>
                    </p>

                    ${
                        isBooked
                        ? `
                            <button
                                type="button"
                                class="edit-appointment-btn"
                                data-id="${escapeHTML(appointment.id)}">
                                تعديل الموعد
                            </button>

                            <button
                                type="button"
                                class="cancel-appointment-btn"
                                data-id="${escapeHTML(appointment.id)}">
                                إلغاء الموعد
                            </button>
                        `
                        : ""
                    }

                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Display appointments error:", error);

        container.innerHTML = `
            <p class="error">
                تعذر تحميل المواعيد.
                ${escapeHTML(error.message)}
            </p>
        `;
    }
}

// =====================================
// 10. إغلاق نافذة تعديل الموعد
// =====================================

function closeEditModal() {
    const modal = getElement("editAppointmentModal");

    if (modal) {
        modal.hidden = true;
    }

    currentEditingAppointment = null;
    timesRequestId++;
}

// =====================================
// 11. فتح نافذة تعديل الموعد
// =====================================

async function openEditAppointment(appointmentId) {
    try {
        const patient = await getCurrentPatient();

        const appointmentRef = doc(db, "appointments", appointmentId);
        const snapshot = await getDoc(appointmentRef);

        if (!snapshot.exists()) {
            throw new Error("الموعد غير موجود.");
        }

        const appointment = snapshot.data();

        if (appointment.patientUid !== patient.uid) {
            throw new Error("لا يمكنك تعديل موعد لا يخصك.");
        }

        if (appointment.status !== "booked") {
            throw new Error("لا يمكن تعديل موعد ملغي.");
        }

        const doctorInput = getElement("editAppointmentDoctor");
        const dateInput = getElement("editAppointmentDate");
        const timeSelect = getElement("editAppointmentTime");
        const modal = getElement("editAppointmentModal");
        const appointmentIdInput = getElement("editAppointmentId");

        if (!doctorInput || !dateInput || !timeSelect || !modal) {
            throw new Error("عناصر نافذة التعديل غير موجودة في الصفحة.");
        }

        currentEditingAppointment = {
            id: appointmentId,
            ...appointment
        };

        populateDoctors();

        if (appointmentIdInput) {
            appointmentIdInput.value = appointmentId;
        }

        doctorInput.value = String(appointment.doctorId);
        dateInput.value = appointment.appointmentDate;
        dateInput.min = getTodayDate();

        await loadEditAppointmentTimes(appointment.appointmentTime);

        modal.hidden = false;

    } catch (error) {
        console.error("Open edit error:", error);
        alert(error.message || "تعذر فتح تعديل الموعد.");
    }
}

// =====================================
// 12. تحميل أوقات تعديل الموعد
// =====================================

async function loadEditAppointmentTimes(selectedTime = null) {
    if (!currentEditingAppointment) return;

    const doctorId = getElement("editAppointmentDoctor")?.value;
    const date = getElement("editAppointmentDate")?.value;
    const timeSelect = getElement("editAppointmentTime");

    if (!timeSelect) return;

    const requestId = ++timesRequestId;

    timeSelect.innerHTML = `
        <option value="">اختر الوقت</option>
    `;

    if (!doctorId || !date) return;

    if (!isValidDateString(date) || date < getTodayDate()) {
        return;
    }

    try {
        // استثناء الموعد القديم فقط إذا لم يتغير الطبيب والتاريخ
        const oldSlotId =
            Number(doctorId) === Number(currentEditingAppointment.doctorId) &&
            date === currentEditingAppointment.appointmentDate
                ? getSlotId(
                    currentEditingAppointment.doctorId,
                    currentEditingAppointment.appointmentDate,
                    currentEditingAppointment.appointmentTime
                )
                : null;

        const times = await getAvailableTimes(
            doctorId,
            date,
            oldSlotId
        );

        if (requestId !== timesRequestId) return;

        if (times.length === 0) {
            timeSelect.innerHTML = `
                <option value="">لا توجد أوقات متاحة</option>
            `;
            return;
        }

        timeSelect.innerHTML = `
            <option value="">اختر الوقت</option>

            ${times.map(time => `
                <option value="${time}">${time}</option>
            `).join("")}
        `;

        if (selectedTime && times.includes(selectedTime)) {
            timeSelect.value = selectedTime;
        }

    } catch (error) {
        console.error("Edit times error:", error);
        alert("حدث خطأ أثناء تحميل الأوقات.");
    }
}

// =====================================
// 13. حفظ تعديلات الموعد
// =====================================

async function saveAppointmentChanges() {
    if (!currentEditingAppointment) return;

    const saveBtn = getElement("saveAppointmentChanges");

    try {
        if (saveBtn) saveBtn.disabled = true;

        const patient = await getCurrentPatient();

        const doctorId = Number(getElement("editAppointmentDoctor")?.value);
        const appointmentDate = getElement("editAppointmentDate")?.value;
        const appointmentTime = getElement("editAppointmentTime")?.value;

        if (!doctorId || !appointmentDate || !appointmentTime) {
            alert("يرجى اختيار الطبيب والتاريخ والوقت.");
            return;
        }

        if (!isFutureDateTime(appointmentDate, appointmentTime)) {
            alert("يرجى اختيار تاريخ ووقت متاحين في المستقبل.");
            return;
        }

        const doctor = getDoctorById(doctorId);

        if (!doctor) {
            alert("الطبيب المختار غير موجود.");
            return;
        }

        const appointmentId = currentEditingAppointment.id;

        const appointmentRef = doc(db, "appointments", appointmentId);

        const oldSlotId = getSlotId(
            currentEditingAppointment.doctorId,
            currentEditingAppointment.appointmentDate,
            currentEditingAppointment.appointmentTime
        );

        const newSlotId = getSlotId(
            doctorId,
            appointmentDate,
            appointmentTime
        );

        const oldSlotRef = doc(db, "appointmentSlots", oldSlotId);
        const newSlotRef = doc(db, "appointmentSlots", newSlotId);

        await runTransaction(db, async transaction => {
            const appointmentSnapshot = await transaction.get(appointmentRef);

            if (!appointmentSnapshot.exists()) {
                throw new Error("الموعد غير موجود.");
            }

            const appointment = appointmentSnapshot.data();

            if (appointment.patientUid !== patient.uid) {
                throw new Error("لا يمكنك تعديل هذا الموعد.");
            }

            if (appointment.status !== "booked") {
                throw new Error("هذا الموعد غير قابل للتعديل.");
            }

            const oldSlotSnapshot = await transaction.get(oldSlotRef);

            if (
                !oldSlotSnapshot.exists() ||
                oldSlotSnapshot.data().appointmentId !== appointmentId
            ) {
                throw new Error("تعذر العثور على حجز الوقت الأصلي.");
            }

            const isSameSlot = oldSlotId === newSlotId;

            if (!isSameSlot) {
                const newSlotSnapshot = await transaction.get(newSlotRef);

                if (newSlotSnapshot.exists()) {
                    throw new Error("الوقت الجديد محجوز مسبقاً.");
                }
            }

            transaction.update(appointmentRef, {
                doctorId,
                doctorName: doctor.name,
                specialty: doctor.specialty,
                clinic: doctor.clinic,
                address: doctor.address,
                doctorPhone: doctor.phone,
                appointmentDate,
                appointmentTime,
                updatedAt: serverTimestamp()
            });

            if (!isSameSlot) {
                transaction.delete(oldSlotRef);

                transaction.set(newSlotRef, {
                    doctorId,
                    appointmentDate,
                    appointmentTime,
                    appointmentId,
                    createdAt: serverTimestamp()
                });
            }
        });

        alert("تم تعديل الموعد بنجاح ❤️");

        closeEditModal();
        await displayAppointments();

    } catch (error) {
        console.error("Edit appointment error:", error);
        alert(error.message || "حدث خطأ أثناء تعديل الموعد.");

    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
}

// =====================================
// 14. إلغاء موعد المريض
// =====================================

async function cancelPatientAppointment(appointmentId) {
    const confirmed = confirm("هل أنت متأكد من إلغاء هذا الموعد؟");

    if (!confirmed) return;

    try {
        const patient = await getCurrentPatient();

        const appointmentRef = doc(db, "appointments", appointmentId);

        await runTransaction(db, async transaction => {
            const appointmentSnapshot = await transaction.get(appointmentRef);

            if (!appointmentSnapshot.exists()) {
                throw new Error("الموعد غير موجود.");
            }

            const appointment = appointmentSnapshot.data();

            if (appointment.patientUid !== patient.uid) {
                throw new Error("لا يمكنك إلغاء موعد لا يخصك.");
            }

            if (appointment.status !== "booked") {
                throw new Error("هذا الموعد ملغي مسبقاً.");
            }

            const slotId = getSlotId(
                appointment.doctorId,
                appointment.appointmentDate,
                appointment.appointmentTime
            );

            const slotRef = doc(db, "appointmentSlots", slotId);
            const slotSnapshot = await transaction.get(slotRef);

            if (
                !slotSnapshot.exists() ||
                slotSnapshot.data().appointmentId !== appointmentId
            ) {
                throw new Error("تعذر العثور على وقت الحجز الأصلي.");
            }

            transaction.update(appointmentRef, {
                status: "cancelled",
                updatedAt: serverTimestamp()
            });

            transaction.delete(slotRef);
        });

        alert("تم إلغاء الموعد بنجاح.");
        await displayAppointments();

    } catch (error) {
        console.error("Cancel appointment error:", error);
        alert(error.message || "حدث خطأ أثناء إلغاء الموعد.");
    }
}

// =====================================
// 15. ربط الأحداث
// =====================================

function setupEvents() {
    const bookingForm = getElement("bookingForm");

    if (bookingForm) {
        bookingForm.addEventListener("submit", addAppointment);
    }

    const doctorSelect = getElement("doctor");
    const dateInput = getElement("date");

    if (doctorSelect) {
        doctorSelect.addEventListener("change", loadBookingTimes);
    }

    if (dateInput) {
        dateInput.addEventListener("change", loadBookingTimes);
    }

    // أزرار تعديل وإلغاء المواعيد
    const appointmentsContainer = getElement("appointmentsList");

    if (appointmentsContainer) {
        appointmentsContainer.addEventListener("click", event => {
            const editButton = event.target.closest(".edit-appointment-btn");
            const cancelButton = event.target.closest(".cancel-appointment-btn");

            if (editButton) {
                openEditAppointment(editButton.dataset.id);
            }

            if (cancelButton) {
                cancelPatientAppointment(cancelButton.dataset.id);
            }
        });
    }

    // البحث عن المواعيد
    const searchButton = getElement("searchAppointmentsBtn");

    if (searchButton) {
        searchButton.addEventListener("click", event => {
            event.preventDefault();
            displayAppointments();
        });
    }

    // تغيير الطبيب أو التاريخ في نافذة التعديل
    const editDoctor = getElement("editAppointmentDoctor");
    const editDate = getElement("editAppointmentDate");

    if (editDoctor) {
        editDoctor.addEventListener("change", () => {
            loadEditAppointmentTimes();
        });
    }

    if (editDate) {
        editDate.addEventListener("change", () => {
            loadEditAppointmentTimes();
        });
    }

    // حفظ التعديلات
    const saveButton = getElement("saveAppointmentChanges");

    if (saveButton) {
        saveButton.addEventListener("click", event => {
            event.preventDefault();
            saveAppointmentChanges();
        });
    }

    // إغلاق النافذة
    const closeButton = getElement("closeEditAppointment");

    if (closeButton) {
        closeButton.addEventListener("click", event => {
            event.preventDefault();
            closeEditModal();
        });
    }

    const modal = getElement("editAppointmentModal");

    if (modal) {
        modal.addEventListener("click", event => {
            if (event.target === modal) {
                closeEditModal();
            }
        });
    }
}

// =====================================
// 16. تشغيل الملف
// =====================================

document.addEventListener("DOMContentLoaded", async () => {
    setupEvents();

    const dateInput = getElement("date");
    const editDateInput = getElement("editAppointmentDate");

    if (dateInput) {
        dateInput.min = getTodayDate();
    }

    if (editDateInput) {
        editDateInput.min = getTodayDate();
    }

    try {
        await waitForAuth();

        if (auth.currentUser) {
            await getCurrentPatient();
        }

        await loadDoctorsFromFirestore();

    } catch (error) {
        console.error("Booking initialization:", error);
    }
});

// =====================================
// 17. إتاحة دالة البحث
// =====================================

window.displayAppointments = displayAppointments;