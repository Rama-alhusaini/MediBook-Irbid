# MediBook Irbid

**Online Doctor Appointment Booking System**

## Description

MediBook Irbid is a web-based application developed to simplify the process of finding doctors and booking medical appointments in Irbid, Jordan.

The system provides separate functionalities for patients and staff, allowing patients to manage their appointments while staff can monitor and manage bookings.

## Features

### Patient
- User registration and authentication.
- Browse and search doctors by specialty.
- Book medical appointments.
- View personal appointments.
- Edit and cancel appointments.
- Prevent duplicate appointment bookings.

### Staff
- Secure staff authentication.
- View all appointments.
- Manage patient bookings.
- Edit and cancel appointments.
- View appointment statistics.

## Technologies

- HTML5
- CSS3
- JavaScript
- Firebase Authentication
- Cloud Firestore
- Git
- GitHub

## Project Structure

```text
MediBook-Irbid/
├── css/
│   └── style.css
├── js/
│   ├── auth.js
│   ├── booking.js
│   ├── doctors-data.js
│   ├── doctors.js
│   ├── firebase.js
│   ├── main.js
│   ├── project.js
│   └── staff.js
├── index.html
├── doctors.html
├── booking.html
├── my-appointments.html
├── login.html
├── signup.html
├── staff.html
└── README.md
```

## Installation and Usage

1. Clone the repository:

   ```bash
   git clone https://github.com/Rama-alhusaini/MediBook-Irbid.git
   ```

2. Navigate to the project directory:

   ```bash
   cd MediBook-Irbid
   ```

3. Open the project in Visual Studio Code.

4. Configure Firebase in `js/firebase.js`.

5. Run the project using the Live Server extension.

6. Open the application in your browser.

## Database

The project uses **Firebase Cloud Firestore** to store and manage:

- Doctors' information.
- User accounts and roles.
- Patient appointments.
- Appointment availability.

Firebase Authentication is used to manage user sign-in and registration.

## Project Objective

The main objective of MediBook Irbid is to provide an accessible and efficient platform for connecting patients with doctors and organizing medical appointments.

## Author

Developed as an academic project at Jadara University.

---

**MediBook Irbid**