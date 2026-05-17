const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
require("dotenv").config();

const cloudinary = require("cloudinary").v2;

const cloudinaryStorage =
  require(
    "multer-storage-cloudinary"
  );

const CloudinaryStorage =
  cloudinaryStorage
    .CloudinaryStorage;

const app = express();

app.use(

  cors({

   origin:
  process.env.CLIENT_URL,

    methods: [

      "GET",

      "POST",

      "PUT",

      "DELETE",

    ],

    allowedHeaders: [

      "Content-Type",

      "Authorization",

      "authorization",

    ],

  })

);
app.use(
  express.json({
    limit: "100mb",
  })
);

app.use(
  express.urlencoded({

    extended: true,

    limit: "100mb",

  })
);


cloudinary.config({

  cloud_name:
    process.env
      .CLOUDINARY_CLOUD_NAME,

  api_key:
    process.env
      .CLOUDINARY_API_KEY,

  api_secret:
    process.env
      .CLOUDINARY_API_SECRET,

});
const storage =
  new CloudinaryStorage({

    cloudinary,

    params: {

      folder:
        "media-vault",

      resource_type:
        "auto",

    },

  });

const upload =
  multer({ storage });

// =========================
// MongoDB Connection
// =========================

mongoose.connect(
  process.env.MONGO_URI
)

.then(() => {

  console.log("MongoDB Connected");

})

.catch((err) => {

  console.log(err);

});




// =========================
// USER SCHEMA
// =========================

const UserSchema = new mongoose.Schema({

  email: String,
  password: String,

});

const User = mongoose.model(
  "User",
  UserSchema
);



// =========================
// FILE SCHEMA
// =========================

const FileSchema = new mongoose.Schema({

  filename: String,

  filepath: String,

  public_id: String,

  filetype: String,

  userId: String,

  category: String,

  folder: {

    type: String,

    default: "General",

  },
  favorite: {

  type: Boolean,

  default: false,

},

});

const File = mongoose.model(
  "File",
  FileSchema
);



// =========================
// AUTH MIDDLEWARE
// =========================

const auth = (req, res, next) => {

  try {

    const token =
      req.headers.authorization;

    if (!token) {

      return res.status(401).json({
        message: "No Token",
      });

    }

    const verified = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    req.user = verified;

    next();

  }

  catch (error) {

    res.status(401).json({
      message: "Invalid Token",
    });

  }

};



// =========================
// REGISTER API
// =========================

app.post("/register", async (req, res) => {

  try {

    const { email, password } =
      req.body;

    const existingUser =
      await User.findOne({ email });

    if (existingUser) {

      return res.json({
        message: "User Already Exists",
      });

    }

    const hashedPassword =
      await bcrypt.hash(password, 10);

    const newUser = new User({

      email,
      password: hashedPassword,

    });

    await newUser.save();

    res.json({
      message: "Registration Successful",
    });

  }

  catch (error) {

    res.status(500).json({
      message: error.message,
    });

  }

});



// =========================
// LOGIN API
// =========================

app.post("/login", async (req, res) => {

  try {

    const { email, password } =
      req.body;

    const user =
      await User.findOne({ email });

    if (!user) {

      return res.json({
        message: "User Not Found",
      });

    }

    const isMatch =
      await bcrypt.compare(
        password,
        user.password
      );

    if (!isMatch) {

      return res.json({
        message: "Wrong Password",
      });

    }

  const token = jwt.sign(

  {

    id: user._id,

  },

  process.env.JWT_SECRET

);

    res.json({

      token,
      user,

    });

  }

  catch (error) {

    res.status(500).json({
      message: error.message,
    });

  }

});





// =========================
// UPLOAD API
// =========================

app.post(
  "/upload",
  auth,
  upload.single("file"),

  async (req, res) => {
    console.log(req.file);

    try {
console.log(
  "Uploading:",
  req.file.originalname
);
      const category =
        req.file.mimetype.startsWith("image")
          ? "photos"
          : req.file.mimetype.startsWith("video")
          ? "videos"
          : "audios";


const newFile = new File({

  filename:

    req.file.originalname ||

    req.file.filename ||

    "file",



  filepath:

    req.file.path ||

    req.file.secure_url ||

    req.file.url,

  public_id:

  req.file.public_id,



  filetype:

    req.file.mimetype,



  userId:

    req.user.id,



  category,



  folder:

    req.body.folder ||

    "General",



  favorite: false,

});

        
      await newFile.save();

      console.log(
  "Upload Complete"
);

      res.json({
        message: "Uploaded Successfully",
      });

    }

    catch (error) {

      res.status(500).json({
        message: error.message,
      });

    }

  }

);


// =========================
// GET FILES API
// =========================

app.get(
  "/files",
  auth,

  async (req, res) => {

    try {

      const files =
        await File.find({

          userId: req.user.id,
          

  })
  

  .sort({ _id: -1 })


      res.json(files);

    }

    catch (error) {

      res.status(500).json({
        message: error.message,
      });

    }

  }

);



// =========================
// MOVE FILES TO FOLDER
// =========================

app.put(
  "/move-files",
  auth,

  async (req, res) => {

    try {

      const {
        fileIds,
        folder,
      } = req.body;


      await File.updateMany(

        {
          _id: {
            $in: fileIds,
          },
        },

        {
          folder,
        }

      );
      
      res.json({

        message:
          "Files moved successfully",

      });

    }

    catch (error) {

      res.status(500).json({

        message:
          error.message,

      });

    }

  }

);

// =========================
// DELETE FILE API
// =========================
app.delete(
  "/delete/:id",
  auth,

  async (req, res) => {

    try {

      const file =
  await File.findOne({

    _id: req.params.id,

    userId: req.user.id,

  });



      if (!file) {

        return res
          .status(404)
          .json({

            message:
              "File Not Found",

          });

      }



      if (file.public_id) {

  await cloudinary.uploader.destroy(

    file.public_id,

    {

      resource_type:

        file.filetype.startsWith(
          "video"
        ) ||

        file.filetype.startsWith(
          "audio"
        )

          ? "video"

          : "image",

    }

  );

}



await File.findByIdAndDelete(
  req.params.id
);



      res.json({

        message:
          "File Deleted",

      });

    }

    catch (error) {

      console.log(error);



      res.status(500).json({

        message:
          "Delete Failed",

      });

    }

  }
);


// =========================
// START SERVER
// =========================

const PORT =
  process.env.PORT || 5000;

app.listen(PORT, () => {

  console.log("Server Running");

});

